import test from 'node:test';
import assert from 'node:assert/strict';
import { PipelineGenerator, type GenerationTrace } from '../lib/generation/pipeline.ts';
import { MockBackend } from '../lib/generation/mock/backend.ts';
import { generationRequest } from './fixtures/generation-request.ts';
import type {
  GenerationBackend,
  GenerationEvent,
  BackendResult,
} from '../lib/contracts/generation.ts';
import type { QuestionV2 } from '../lib/question-types/index.ts';
const done = (events: GenerationEvent[]) => {
  const event = events.find((e) => e.type === 'done');
  assert.ok(event);
  return event;
};

test('default call budget funds initial and one repair; repair option cannot exceed two rounds', async () => {
  for (const [options, expectedCalls] of [
    [{}, 10],
    [{ repairRounds: 99, callBudget: 100 }, 15],
  ] as const) {
    const base = new MockBackend();
    const traces: GenerationTrace[] = [];
    const backend: GenerationBackend = {
      draft: async (input, opts) => {
        const result = await base.draft(input, opts);
        (result.value as QuestionV2[])[0].answer = 2;
        return result;
      },
      solve: base.solve.bind(base),
      critique: base.critique.bind(base),
    };
    const events = await Array.fromAsync(
      new PipelineGenerator(backend, { ...options, onTrace: (t) => traces.push(t) }).generate(
        generationRequest(1),
        {},
      ),
    );
    assert.equal(traces.filter((t) => t.type === 'call').length, expectedCalls);
    assert.equal(done(events).exam.questions[0].verification?.verdict, 'review');
  }
});
test('default scheduler caps concurrent draft, solve and critique work at six', async () => {
  const base = new MockBackend({ delayMs: 2 });
  let active = 0;
  let peak = 0;
  const call = async (operation: () => Promise<BackendResult>) => {
    active++;
    peak = Math.max(peak, active);
    try {
      return await operation();
    } finally {
      active--;
    }
  };
  const backend: GenerationBackend = {
    draft: (input, opts) => call(() => base.draft(input, opts)),
    solve: (input, opts) => call(() => base.solve(input, opts)),
    critique: (input, opts) => call(() => base.critique(input, opts)),
  };
  done(await Array.fromAsync(new PipelineGenerator(backend).generate(generationRequest(12), {})));
  assert.equal(peak, 6);
  assert.equal(active, 0);
});
test('deadline retains available drafts for review and absorbs late backend rejection', async () => {
  const base = new MockBackend();
  const unhandled: unknown[] = [];
  const listener = (error: unknown) => unhandled.push(error);
  process.on('unhandledRejection', listener);
  try {
    const backend: GenerationBackend = {
      draft: base.draft.bind(base),
      solve: async () => {
        await new Promise((r) => setTimeout(r, 30));
        throw new Error('synthetic delayed failure');
      },
      critique: base.critique.bind(base),
    };
    const result = done(
      await Array.fromAsync(
        new PipelineGenerator(backend, { deadlineMs: 5 }).generate(generationRequest(2), {}),
      ),
    );
    assert.equal(result.exam.questions.length, 2);
    assert.ok(result.exam.questions.every((q) => q.verification?.verdict === 'review'));
    await new Promise((r) => setTimeout(r, 40));
    assert.deepEqual(unhandled, []);
  } finally {
    process.removeListener('unhandledRejection', listener);
  }
});
test('source-evidence checks and semantic findings survive successful solver votes', async () => {
  const base = new MockBackend();
  const backend: GenerationBackend = {
    draft: async (input, options) => {
      const result = await base.draft(input, options);
      (result.value as QuestionV2[])[0].evidence = [
        { quote: 'Volcanoes transform distant geological landscapes.' },
      ];
      return result;
    },
    solve: base.solve.bind(base),
    critique: async () => ({
      value: { warnings: [{ reason: '오답 보기를 검토해 주세요.', evidence: '합성 검토' }] },
      model: 'mock/critic',
      usage: { promptTokens: null, completionTokens: null, totalTokens: null, costUsd: null },
    }),
  };
  const result = done(
    await Array.fromAsync(new PipelineGenerator(backend).generate(generationRequest(1), {})),
  );
  assert.ok(result.exam.qualityWarnings?.some((w) => w.reason.includes('입력 지문')));
  assert.ok(result.exam.qualityWarnings?.some((w) => w.reason.includes('오답 보기')));
  assert.equal(result.exam.questions[0].verification?.verdict, 'review');
});

test('usage and trace copy only finite numeric accounting fields from backend metadata', async () => {
  const base = new MockBackend();
  const trace: GenerationTrace[] = [];
  const backend: GenerationBackend = {
    draft: async (input, options) => {
      const result = await base.draft(input, options);
      return {
        ...result,
        usage: { ...result.usage, costUsd: Number.NaN, debug: 'PRIVATE_BODY_SENTINEL' },
      };
    },
    solve: base.solve.bind(base),
    critique: base.critique.bind(base),
  };
  const events = await Array.fromAsync(
    new PipelineGenerator(backend, { onTrace: (t) => trace.push(t) }).generate(
      generationRequest(1),
      {},
    ),
  );
  const usage = events.filter((e) => e.type === 'usage');
  assert.ok(!JSON.stringify({ usage, trace }).includes('PRIVATE_BODY_SENTINEL'));
  assert.equal(usage[0].usage.costUsd, null);
});
