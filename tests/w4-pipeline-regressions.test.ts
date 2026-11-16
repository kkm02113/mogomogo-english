import test from 'node:test';
import assert from 'node:assert/strict';
import { PipelineGenerator } from '../lib/generation/pipeline.ts';
import type { QuestionV2 } from '../lib/question-types/index.ts';
import { MockBackend } from '../lib/generation/mock/backend.ts';
import { syntheticQuestion } from '../lib/generation/mock/fixtures.ts';
import { generationRequest } from './fixtures/generation-request.ts';
import { verifyQuestion } from '../lib/generation/verify/index.ts';
import { balanceAnswers } from '../lib/generation/postprocess/index.ts';
import type {
  GenerationBackend,
  GenerationEvent,
  DraftInput,
  GenerationSlot,
} from '../lib/contracts/generation.ts';
const done = (events: GenerationEvent[]) => {
  const result = events.find((e) => e.type === 'done');
  assert.ok(result);
  return result;
};
test('native and legacy order shuffle whole choices for independent solving while preserving labels', async () => {
  for (const type of [
    { typeId: 'order' },
    { typeId: 'long_order' },
    { typeId: 'legacy', legacyType: 'order' },
  ] as const) {
    const request = generationRequest(1);
    Object.assign(request.slots[0], type);
    const base = new MockBackend();
    const draft = await base.draft(
      { request, slots: request.slots, attempt: 0, avoidChoices: [] },
      {},
    );
    const q = (draft.value as QuestionV2[])[0];
    if (q.typeId === 'legacy')
      q.choices = ['(A)-(B)-(C)', '(A)-(C)-(B)', '(B)-(A)-(C)', '(B)-(C)-(A)', '(C)-(A)-(B)'];
    const orders: string[][] = [];
    const backend: GenerationBackend = {
      draft: base.draft.bind(base),
      solve: async (input) => {
        orders.push(input.choices);
        const chosen = input.choices.indexOf(q.choices[0]) + 1;
        return {
          value: { kind: 'choice', chosen, validOptions: [chosen] },
          model: 'mock/solver',
          usage: draft.usage,
        };
      },
    };
    const verification = await verifyQuestion({
      question: q,
      source: request.passages[0],
      requestId: request.requestId,
      draftModel: draft.model,
      backend,
    });
    assert.equal(verification.verdict, 'pass');
    assert.equal(new Set(orders.map((order) => order.join('|'))).size, 3, type.typeId);
    assert.ok(verification.votes.every((v) => v.kind === 'choice' && v.chosen === 1));
  }
});
test('summary choice balancing changes option position without changing A/B blank labels or data', () => {
  const request = generationRequest(5);
  const questions = request.slots.map((slot) => syntheticQuestion({ ...slot, typeId: 'summary' }));
  const result = balanceAnswers(questions, request.passages);
  assert.deepEqual(
    result.questions.map((q) => q.answer),
    [1, 2, 3, 4, 5],
  );
  for (const [i, q] of result.questions.entries()) {
    assert.deepEqual(q.data, questions[i].data);
    assert.equal(q.choices[Number(q.answer) - 1], '(A) share (B) cooperate');
  }
});
test('regenerate forwards explicit attempt and avoidance to exactly the selected unit', async () => {
  const request = generationRequest();
  const base = new MockBackend();
  const inputs: DraftInput[] = [];
  const backend: GenerationBackend = {
    draft: async (input, options) => {
      inputs.push(input);
      return base.draft(input, options);
    },
    solve: base.solve.bind(base),
    critique: base.critique.bind(base),
  };
  const events = await Array.fromAsync(
    new PipelineGenerator(backend).regenerate(
      {
        request,
        unit: { id: 'slot:q2', slots: [request.slots[1]] },
        attempt: 2,
        avoidChoices: ['Passed distractor'],
      },
      {},
    ),
  );
  assert.equal(done(events).exam.questions.length, 1);
  assert.equal(inputs[0].attempt, 2);
  assert.deepEqual(inputs[0].avoidChoices, ['Passed distractor']);
  assert.deepEqual(
    inputs[0].slots.map((s: GenerationSlot) => s.id),
    ['q2'],
  );
});
test('persistent failure becomes review and unavailable writing critique never calls choice solver', async () => {
  const request = generationRequest(2);
  request.slots[1].typeId = 'legacy';
  request.slots[1].legacyType = 'writing';
  const base = new MockBackend();
  let draftCalls = 0;
  const backend: GenerationBackend = {
    draft: async (input, options) => {
      draftCalls++;
      const result = await base.draft(input, options);
      if (input.slots[0].id === 'q1') (result.value as QuestionV2[])[0].answer = 2;
      return result;
    },
    solve: async (input, options) => {
      assert.notEqual(input.legacyType, 'writing');
      return base.solve(input, options);
    },
  };
  const result = done(await Array.fromAsync(new PipelineGenerator(backend).generate(request, {})));
  assert.equal(draftCalls, 3);
  assert.ok(result.exam.questions.every((q) => q.verification?.verdict === 'review'));
  assert.ok(result.exam.qualityWarnings?.some((w) => w.reason.includes('의미 검토')));
});
test('staggered units retain blueprint order and cancelled pending next produces no new events', async () => {
  const request = generationRequest();
  const base = new MockBackend();
  const backend: GenerationBackend = {
    draft: async (input, options) => {
      await new Promise((r) => setTimeout(r, input.slots[0].id === 'q1' ? 15 : 1));
      return base.draft(input, options);
    },
    solve: base.solve.bind(base),
    critique: base.critique.bind(base),
  };
  const result = done(await Array.fromAsync(new PipelineGenerator(backend).generate(request, {})));
  assert.deepEqual(
    result.exam.questions.map((q) => q.id),
    ['q1', 'q2', 'q3'],
  );
  const iterator = new PipelineGenerator(new MockBackend({ delayMs: 50 })).generate(request, {});
  await iterator.next();
  const pending = iterator.next();
  await iterator.return!();
  assert.equal((await pending).done, true);
});

test('partial grouped drafts retain valid questions and identify the missing slots', async () => {
  const request = generationRequest(3);
  for (const slot of request.slots) {
    slot.groupId = 'group';
    slot.groupInstruction = '함께 읽으세요';
  }
  const base = new MockBackend();
  const backend: GenerationBackend = {
    draft: async (input, options) => {
      const result = await base.draft(input, options);
      return { ...result, value: (result.value as unknown[]).slice(0, 2) };
    },
    solve: base.solve.bind(base),
    critique: base.critique.bind(base),
  };
  const result = done(await Array.fromAsync(new PipelineGenerator(backend).generate(request, {})));
  assert.deepEqual(
    result.exam.questions.map((q) => q.id),
    ['q1', 'q2'],
  );
  assert.deepEqual(result.failedSlots, ['q3']);
  assert.deepEqual(result.exam.groups[0].questionIds, ['q1', 'q2']);
});

test('shrinking or throwing group repair preserves prior questions and their review findings', async () => {
  for (const retry of ['shorter', 'throws']) {
    const request = generationRequest(3);
    for (const slot of request.slots) {
      slot.groupId = 'g1';
      slot.groupInstruction = '함께 읽으세요';
    }
    const base = new MockBackend();
    const backend: GenerationBackend = {
      draft: async (input, options) => {
        if (input.attempt && retry === 'throws') throw new Error('synthetic retry failure');
        const result = await base.draft(input, options);
        const questions = (result.value as QuestionV2[]).slice(0, input.attempt ? 1 : 2);
        questions[0].explanation = input.attempt
          ? 'Replacement explanation'
          : 'Retained explanation';
        return { ...result, value: questions };
      },
      solve: base.solve.bind(base),
      critique: async (input, options) => {
        const result = await base.critique(input, options);
        return {
          ...result,
          value: {
            warnings: input.question.id === 'q2' ? [{ reason: 'Retained semantic finding' }] : [],
          },
        };
      },
    };
    const result = done(
      await Array.fromAsync(new PipelineGenerator(backend).generate(request, {})),
    );
    assert.deepEqual(
      result.exam.questions.map((q) => q.id),
      ['q1', 'q2'],
      retry,
    );
    assert.equal(result.exam.questions[0].explanation, 'Retained explanation');
    assert.equal(result.exam.questions[1].verification?.verdict, 'review');
    assert.deepEqual(result.exam.groups[0].questionIds, ['q1', 'q2']);
    assert.deepEqual(result.failedSlots, ['q3']);
    assert.equal(result.partial, true);
    assert.ok(result.exam.questions.every((q) => !q.reviewed));
    assert.ok(
      result.exam.qualityWarnings?.some(
        (w) =>
          w.questionId === 'q2' &&
          w.reason === 'Retained semantic finding' &&
          w.acknowledgedAt === null,
      ),
    );
    assert.ok(result.exam.qualityWarnings?.some((w) => w.reason.includes('누락')));
  }
});

test('oversized bracket solver votes preserve other questions and require review', async () => {
  const request = generationRequest(2);
  request.slots[1].typeId = 'legacy';
  request.slots[1].legacyType = 'bracket';
  const words = Array(101).fill('zindle');
  const source = words.join(' ');
  const base = new MockBackend();
  const backend: GenerationBackend = {
    draft: async (input, options) => {
      const result = await base.draft(input, options);
      const question = (result.value as QuestionV2[])[0];
      if (question.id === 'q2') {
        question.segments = [{ text: source }];
        question.answer = `[${words[0]}] ${words.slice(1).join(' ')}`;
        question.evidence = [{ quote: source, start: 0, end: source.length }];
      }
      return result;
    },
    solve: async (input, options) => {
      if (input.legacyType !== 'bracket') return base.solve(input, options);
      return {
        value: { kind: 'brackets', text: words.map((word) => `[${word}]`).join(' ') },
        model: 'mock/solver',
        usage: { promptTokens: 0, completionTokens: 0, totalTokens: 0, costUsd: 0 },
      };
    },
    critique: base.critique.bind(base),
  };
  const result = done(await Array.fromAsync(new PipelineGenerator(backend).generate(request, {})));
  assert.deepEqual(
    result.exam.questions.map((q) => q.id),
    ['q1', 'q2'],
  );
  const bracket = result.exam.questions[1];
  assert.equal(bracket.verification?.verdict, 'review');
  assert.deepEqual(
    bracket.verification?.votes,
    Array(3).fill({
      kind: 'brackets',
      spans: null,
      sentenceIntact: false,
    }),
  );
});
