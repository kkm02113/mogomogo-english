import test from 'node:test';
import assert from 'node:assert/strict';
import { defaultExamSettings, examV2Schema } from '../lib/domain/exam-v2.ts';
import { registry, type QuestionV2 } from '../lib/question-types/index.ts';
import { buildGenerationUnits } from '../lib/generation/blueprint.ts';
import { MockBackend } from '../lib/generation/mock/backend.ts';

const request = {
  requestId: 'b8fe5d36-865f-4fd5-89c4-46892500c893',
  title: '합성 시험',
  difficulty: '보통' as const,
  settings: defaultExamSettings,
  passages: [{ id: 'p1', segments: [{ text: 'A source passage.' }] }],
  slots: [{ id: 'q1', typeId: 'topic' as const, passageId: 'p1', number: 18, points: 2 as const }],
};
test('blueprint preserves every slot and combines only matching shared groups', () => {
  const slots = [
    request.slots[0],
    { ...request.slots[0], id: 'q2', number: 19, groupId: 'g', groupInstruction: '함께 읽으세요' },
    { ...request.slots[0], id: 'q3', number: 20, groupId: 'g', groupInstruction: '함께 읽으세요' },
  ];
  assert.deepEqual(
    buildGenerationUnits({ ...request, slots }).map((unit) => unit.slots.map((s) => s.id)),
    [['q1'], ['q2', 'q3']],
  );
});
test('blueprint rejects invalid references, duplicates, unsupported types and invalid groups', () => {
  for (const slots of [
    [{ ...request.slots[0], passageId: 'missing' }],
    [request.slots[0], { ...request.slots[0], number: 19 }],
    [{ ...request.slots[0], typeId: 'not_a_type' }],
    [{ ...request.slots[0], groupId: 'g' }],
    Array.from({ length: 61 }, (_, i) => ({ ...request.slots[0], id: `q${i}`, number: i + 1 })),
  ])
    assert.throws(() => buildGenerationUnits({ ...request, slots } as never));
});
test('mock creates schema-valid synthetic questions with evidence and server slot fields for every supported type', async () => {
  const backend = new MockBackend();
  const types: { typeId: string; legacyType?: string }[] = [
    ...Object.keys(registry).map((typeId) => ({ typeId })),
    ...['order', 'grammar', 'topic', 'content', 'bracket', 'writing'].map((legacyType) => ({
      typeId: 'legacy',
      legacyType,
    })),
  ];
  for (const [i, type] of types.entries()) {
    const slot = { ...request.slots[0], ...type, id: `q${i}`, number: i + 1 };
    const result = await backend.draft(
      { request, slots: [slot], attempt: 0, avoidChoices: [] } as never,
      {},
    );
    const q = (result.value as QuestionV2[])[0];
    assert.equal(q.id, slot.id);
    assert.equal(q.reviewed, false);
    assert.equal(result.usage.costUsd, 0);
    const exam = {
      title: request.title,
      difficulty: request.difficulty,
      settings: request.settings,
      passages: request.passages,
      id: request.requestId,
      schemaVersion: 2,
      createdAt: '2026-11-12T00:00:00.000Z',
      sample: false,
      groups: [],
      questions: [q],
    };
    assert.equal(
      examV2Schema.safeParse(exam).success,
      true,
      `${type.typeId} ${'legacyType' in type ? type.legacyType : ''}`,
    );
    if (type.legacyType !== undefined && !['bracket', 'writing'].includes(type.legacyType))
      assert.equal(typeof q.answer, 'string');
  }
});
test('mock solver scenarios return votes, malformed data, failure and honor cancellation', async () => {
  const slot = request.slots[0];
  const backend = new MockBackend();
  const draft = await backend.draft({ request, slots: [slot], attempt: 0, avoidChoices: [] }, {});
  const q = (draft.value as QuestionV2[])[0];
  const input = {
    requestId: request.requestId,
    questionId: q.id,
    typeId: q.typeId,
    stem: q.stem,
    body: q.segments!,
    choices: q.choices,
    attempt: 0,
  };
  const result = await backend.solve(input, {});
  assert.deepEqual(result.value, { kind: 'choice', chosen: 1, validOptions: [1] });
  assert.notEqual(result.model, draft.model);
  const bad = new MockBackend({ scenario: 'malformed' });
  assert.notDeepEqual((await bad.solve(input, {})).value, result.value);
  await assert.rejects(new MockBackend({ scenario: 'all-failure' }).solve(input, {}));
  const controller = new AbortController();
  controller.abort();
  await assert.rejects(backend.solve(input, { signal: controller.signal }));
});
test('mock disagreement, partial failures and delayed cancellation are deterministic', async () => {
  const input = {
    requestId: request.requestId,
    questionId: 'q1',
    typeId: 'topic' as const,
    stem: '문제',
    body: [{ text: '합성' }],
    choices: ['a', 'b', 'c', 'd', 'e'],
    attempt: 1,
  };
  const disagreement = new MockBackend({ scenario: 'disagreement' });
  const draft = await disagreement.draft(
    { request, slots: request.slots, attempt: 0, avoidChoices: [] },
    {},
  );
  input.choices = (draft.value as QuestionV2[])[0].choices;
  assert.deepEqual((await disagreement.solve(input, {})).value, {
    kind: 'choice',
    chosen: 2,
    validOptions: [2],
  });
  const partial = new MockBackend({ scenario: 'partial-failure' });
  await assert.rejects(partial.solve({ ...input, attempt: 0 }, {}));
  assert.equal((await partial.solve(input, {})).model, 'mock/solver');
  const controller = new AbortController();
  const pending = new MockBackend({ delayMs: 1000 }).solve(input, { signal: controller.signal });
  controller.abort();
  await assert.rejects(pending);
});
test('blueprint rejects inconsistent group passage or instruction and inherited type names', () => {
  const group = { ...request.slots[0], groupId: 'g', groupInstruction: '읽으세요' };
  assert.throws(() =>
    buildGenerationUnits({
      ...request,
      slots: [group, { ...group, id: 'q2', number: 19, groupInstruction: '다르게' }],
    }),
  );
  assert.throws(() =>
    buildGenerationUnits({ ...request, slots: [{ ...group, typeId: 'toString' }] } as never),
  );
});

test('mock semantic critique accepts a candidate and its teacher source with known zero usage', async () => {
  const backend = new MockBackend();
  const draft = await backend.draft(
    { request, slots: request.slots, attempt: 0, avoidChoices: [] },
    {},
  );
  const question = (draft.value as QuestionV2[])[0];
  const result = await backend.critique({ question, source: request.passages[0] }, {});
  assert.deepEqual(result.value, { warnings: [] });
  assert.equal(result.usage.costUsd, 0);
  assert.equal(result.model, 'mock/critic');
});

test('mock solver finds the private correct choice after choices are shuffled', async () => {
  const backend = new MockBackend();
  const draft = await backend.draft(
    { request, slots: request.slots, attempt: 0, avoidChoices: [] },
    {},
  );
  const question = (draft.value as QuestionV2[])[0];
  const choices = [
    question.choices[1],
    question.choices[2],
    question.choices[0],
    question.choices[3],
    question.choices[4],
  ];
  const result = await backend.solve(
    {
      requestId: request.requestId,
      questionId: question.id,
      typeId: question.typeId,
      stem: question.stem,
      body: question.segments!,
      choices,
      attempt: 0,
    },
    {},
  );
  assert.deepEqual(result.value, { kind: 'choice', chosen: 3, validOptions: [3] });
});

test('partial draft failure affects only even-numbered units across retries', async () => {
  const backend = new MockBackend({ scenario: 'partial-failure' });
  const odd = { ...request.slots[0], number: 19 };
  const even = { ...request.slots[0], id: 'q2', number: 20 };
  for (const attempt of [0, 1]) {
    assert.equal(
      (
        (await backend.draft({ request, slots: [odd], attempt, avoidChoices: [] }, {}))
          .value as QuestionV2[]
      ).length,
      1,
    );
    await assert.rejects(backend.draft({ request, slots: [even], attempt, avoidChoices: [] }, {}));
  }
});

test('standalone and group IDs remain distinct regardless of their input order', () => {
  const standalone = { ...request.slots[0], id: 'g' };
  const grouped = {
    ...request.slots[0],
    id: 'q2',
    number: 19,
    groupId: 'g',
    groupInstruction: '읽으세요',
  };
  for (const slots of [
    [standalone, grouped],
    [grouped, standalone],
  ]) {
    const units = buildGenerationUnits({ ...request, slots });
    assert.equal(new Set(units.map((unit) => unit.id)).size, 2);
  }
});

test('interleaved requests with the same question ID retain independent mock answers', async () => {
  const backend = new MockBackend();
  const second = {
    ...request,
    requestId: '79827123-7107-41e3-a851-3f7898093797',
    slots: [{ ...request.slots[0], typeId: 'grammar' as const }],
  };
  const firstDraft = await backend.draft(
    { request, slots: request.slots, attempt: 0, avoidChoices: [] },
    {},
  );
  const secondDraft = await backend.draft(
    { request: second, slots: second.slots, attempt: 0, avoidChoices: [] },
    {},
  );
  for (const [req, draft] of [
    [request, firstDraft],
    [second, secondDraft],
  ] as const) {
    const q = (draft.value as QuestionV2[])[0];
    const vote = await backend.solve(
      {
        requestId: req.requestId,
        questionId: q.id,
        typeId: q.typeId,
        stem: q.stem,
        body: q.segments!,
        choices: q.choices,
        attempt: 0,
      },
      {},
    );
    assert.deepEqual(vote.value, { kind: 'choice', chosen: 1, validOptions: [1] });
  }
});
