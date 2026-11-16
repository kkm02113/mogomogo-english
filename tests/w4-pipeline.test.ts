import test from 'node:test';
import assert from 'node:assert/strict';
import type { GenerationTrace } from '../lib/generation/pipeline.ts';
import { MockBackend } from '../lib/generation/mock/backend.ts';
import { registry } from '../lib/question-types/index.ts';
import { examV2Schema, canExportV2 } from '../lib/domain/exam-v2.ts';
import { generationRequest } from './fixtures/generation-request.ts';
import type { GenerationBackend, GenerationEvent } from '../lib/contracts/generation.ts';

import * as pipeline from '../lib/generation/pipeline.ts';
async function run(backend: GenerationBackend, count = 3, options = {}) {
  assert.ok(pipeline, 'shared generation pipeline is available');
  return Array.fromAsync(
    new pipeline.PipelineGenerator(backend, options).generate(generationRequest(count), {}),
  );
}
const done = (events: GenerationEvent[]) => {
  const event = events.find((e) => e.type === 'done');
  assert.ok(event, JSON.stringify(events.filter((e) => e.type === 'error')));
  return event;
};
test('actual pipeline creates ordered 28-type blueprint and keeps all items unreviewed', async () => {
  assert.ok(pipeline, 'shared generation pipeline is available');
  const request = generationRequest(28);
  const types = Object.keys(registry) as (keyof typeof registry)[];
  request.slots.forEach((slot, i) => {
    slot.typeId = types[i % types.length];
  });
  request.slots[0].groupId = request.slots[1].groupId = 'g1';
  request.slots[0].groupInstruction = request.slots[1].groupInstruction = '함께 읽으세요';
  const events = await Array.fromAsync(new pipeline.MockGenerator().generate(request, {}));
  const result = done(events);
  assert.equal(result.exam.questions.length, 28);
  assert.deepEqual(
    result.exam.questions.map((q) => q.id),
    request.slots.map((s) => s.id),
  );
  assert.deepEqual(result.exam.groups[0].questionIds, ['q1', 'q2']);
  assert.equal(examV2Schema.safeParse(result.exam).success, true);
  assert.equal(canExportV2(result.exam), false);
  assert.ok(result.exam.questions.every((q) => !q.reviewed && q.verification?.votes.length === 3));
  assert.ok(result.exam.qualityWarnings?.every((w) => w.acknowledgedAt === null));
});
test('sixty overlapping questions produce bounded schema-valid warnings', async () => {
  const result = done(await run(new MockBackend(), 60));
  assert.equal(result.exam.questions.length, 60);
  assert.ok((result.exam.qualityWarnings?.length ?? 0) <= 600);
  assert.equal(examV2Schema.safeParse(result.exam).success, true);
});
test('partial drafts explicitly identify failed slots and all failure emits no exam', async () => {
  const partial = done(await run(new MockBackend({ scenario: 'partial-failure' })));
  assert.equal(partial.partial, true);
  assert.deepEqual(partial.failedSlots, ['q1', 'q3']);
  assert.ok(partial.exam.qualityWarnings?.some((w) => w.reason.includes('누락')));
  const failed = await run(new MockBackend({ scenario: 'all-failure' }));
  assert.ok(failed.some((e) => e.type === 'error'));
  assert.ok(!failed.some((e) => e.type === 'done'));
});
test('malformed independent votes degrade review and never erase valid drafts', async () => {
  const result = done(await run(new MockBackend({ scenario: 'malformed' })));
  assert.ok(result.exam.questions.every((q) => q.verification?.verdict === 'review'));
});
test('one failed unit alone is repaired with passed choices as avoidance', async () => {
  const base = new MockBackend();
  const drafts: { id: string; attempt: number; avoid: string[] }[] = [];
  const backend: GenerationBackend = {
    draft: async (input, options) => {
      drafts.push({ id: input.slots[0].id, attempt: input.attempt, avoid: input.avoidChoices });
      const result = await base.draft(input, options);
      if (input.slots[0].id === 'q2' && input.attempt === 0)
        (result.value as { answer: number }[])[0].answer = 2;
      return result;
    },
    solve: (input, options) => base.solve(input, options),
    critique: (input, options) => base.critique(input, options),
  };
  const result = done(await run(backend));
  assert.deepEqual(
    drafts.filter((d) => d.attempt === 1).map((d) => d.id),
    ['q2'],
  );
  assert.ok(drafts.find((d) => d.attempt === 1)!.avoid.length >= 5);
  assert.ok(result.exam.questions.every((q) => q.verification?.verdict === 'pass'));
});
test('all backend methods share the concurrency cap and solver DTO is answer-free', async () => {
  const base = new MockBackend({ delayMs: 2 });
  let active = 0;
  let peak = 0;
  let solves = 0;
  const wrap = (method: keyof GenerationBackend) => async (input: never, options: never) => {
    active++;
    peak = Math.max(active, peak);
    if (method === 'solve') {
      solves++;
      assert.deepEqual(Object.keys(input).sort(), [
        'attempt',
        'body',
        'choices',
        'questionId',
        'requestId',
        'stem',
        'typeId',
      ]);
    }
    try {
      return await base[method](input, options);
    } finally {
      active--;
    }
  };
  const backend = { draft: wrap('draft'), solve: wrap('solve'), critique: wrap('critique') };
  done(await run(backend, 8, { concurrency: 2 }));
  assert.ok(peak > 1);
  assert.ok(peak <= 2);
  assert.equal(solves, 24);
  assert.equal(active, 0);
});
test('budget retains drafted questions for review and trace excludes bodies', async () => {
  const traces: GenerationTrace[] = [];
  const result = done(
    await run(new MockBackend(), 3, {
      callBudget: 3,
      onTrace: (t: GenerationTrace) => traces.push(t),
    }),
  );
  assert.ok(result.exam.questions.every((q) => q.verification?.verdict === 'review'));
  assert.equal(traces.filter((t) => t.type === 'call').length, 3);
  assert.ok(!JSON.stringify(traces).includes('Teams share'));
  const complete = traces.find((t) => t.type === 'complete');
  assert.equal(complete?.callCount, 3);
});
test('abort and consumer return stop new calls and events; deadline settles safely', async () => {
  assert.ok(pipeline);
  let calls = 0;
  const base = new MockBackend({ delayMs: 5 });
  const backend: GenerationBackend = {
    draft: async (input, options) => {
      calls++;
      return base.draft(input, options);
    },
    solve: async (input, options) => {
      calls++;
      return base.solve(input, options);
    },
    critique: async (input, options) => {
      calls++;
      return base.critique(input, options);
    },
  };
  const controller = new AbortController();
  const iterator = new pipeline.PipelineGenerator(backend, { concurrency: 1 })
    .generate(generationRequest(8), { signal: controller.signal })
    [Symbol.asyncIterator]();
  await iterator.next();
  controller.abort();
  const previous = calls;
  assert.equal((await iterator.next()).done, true);
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(calls, previous);
  const early = new pipeline.PipelineGenerator(backend)
    .generate(generationRequest(8), {})
    [Symbol.asyncIterator]();
  await early.next();
  await early.return!();
  const returned = calls;
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(calls, returned);
  const timed = await run(new MockBackend({ delayMs: 30 }), 3, { deadlineMs: 2 });
  assert.ok(timed.some((e) => e.type === 'error'));
});

test('usage progress matches completed backend calls and contains metadata only', async () => {
  const events = await run(new MockBackend(), 2);
  const usage = events.filter((e) => e.type === 'usage');
  assert.equal(usage.length, 10);
  assert.ok(usage.every((e) => e.usage.costUsd === 0 && e.model?.startsWith('mock/')));
  assert.ok(!JSON.stringify(usage).includes('Teams share'));
  assert.ok(usage.every((e) => Object.keys(e).sort().join(',') === 'model,type,usage'));
});
