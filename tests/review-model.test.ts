import test from 'node:test';
import assert from 'node:assert/strict';
import { createSampleExam } from '../lib/sample.ts';
import { canExport, toExamV2, toExamView, type Exam } from '../lib/exam.ts';
import { createReviewPrefs, workspaceUiSchema } from '../lib/review/state.ts';
import {
  filterQuestions,
  reviewStats,
  nextQuestionId,
  eligibleReviewIds,
  highlightEvidence,
} from '../lib/review/model.ts';
import { deleteQuestions } from '../lib/review/mutations.ts';
import { buildRegenerationRequest, mergeRegeneration } from '../lib/review/regeneration.ts';
import { parseGenerationInput } from '../lib/generation/api-input.ts';
import { MockGenerator } from '../lib/generation/pipeline.ts';

function fixture(): Exam {
  const sample = createSampleExam();
  return {
    ...sample,
    questions: sample.questions.slice(0, 3).map((q, i) => ({
      ...q,
      id: `00000000-0000-4000-8000-00000000000${i + 1}`,
      number: 18 + i,
    })),
  };
}
const ids = [
  '00000000-0000-4000-8000-000000000001',
  '00000000-0000-4000-8000-000000000002',
  '00000000-0000-4000-8000-000000000003',
];
const warning = (questionId: string, id = 'warning-1') => ({
  id,
  questionId,
  reason: '합성 경고',
  evidence: '',
  acknowledgedAt: null,
});

test('filters use current review, warning, verification, type, passage and modified state', () => {
  const exam = fixture();
  exam.questions[0].reviewed = true;
  exam.questions[2].verification = {
    verdict: 'review',
    votes: [],
    agreed: false,
    reasons: ['확인 필요'],
  };
  exam.qualityWarnings = [warning(ids[1])];
  const prefs = createReviewPrefs();
  assert.deepEqual(
    filterQuestions(exam, { ...prefs, status: 'unreviewed' }).map((q) => q.id),
    ids.slice(1),
  );
  assert.deepEqual(
    filterQuestions(exam, { ...prefs, status: 'warnings' }).map((q) => q.id),
    [ids[1]],
  );
  assert.deepEqual(
    filterQuestions(exam, { ...prefs, status: 'verification' }).map((q) => q.id),
    [ids[2]],
  );
  assert.deepEqual(
    filterQuestions(exam, { ...prefs, type: 'grammar' }).map((q) => q.id),
    [ids[1]],
  );
  assert.deepEqual(
    filterQuestions(exam, { ...prefs, passageId: ids[0] }).map((q) => q.id),
    [ids[0]],
  );
  assert.deepEqual(
    filterQuestions(exam, { ...prefs, status: 'modified', modifiedIds: [ids[2]] }).map((q) => q.id),
    [ids[2]],
  );
  assert.deepEqual(reviewStats(exam), {
    total: 3,
    reviewed: 1,
    warnings: 1,
    verification: 1,
    answers: [0, 2, 0, 1, 0],
    writing: 0,
  });
});

test('movement finds remaining neighbors after current item leaves a filter and wraps only to another item', () => {
  const exam = fixture();
  assert.equal(nextQuestionId(exam, [ids[0], ids[2]], ids[1], 1), ids[2]);
  assert.equal(nextQuestionId(exam, [ids[0], ids[2]], ids[1], -1), ids[0]);
  assert.equal(nextQuestionId(exam, [ids[0]], ids[2], 1), ids[0]);
  assert.equal(nextQuestionId(exam, [ids[0]], ids[0], 1), null);
  assert.equal(nextQuestionId(exam, [], ids[0], 1), null);
});

test('bulk review excludes invalid, warned and failed/review verification questions', () => {
  const exam = fixture();
  exam.qualityWarnings = [warning(ids[1])];
  exam.questions[2].verification = { verdict: 'fail', votes: [], agreed: false, reasons: [] };
  assert.deepEqual(eligibleReviewIds(exam, ids), [ids[0]]);
  exam.questions[0].answer = '';
  assert.deepEqual(eligibleReviewIds(exam, ids), []);
});

test('evidence highlighting returns safe text spans, overlapping quotes and missing evidence', () => {
  assert.deepEqual(highlightEvidence('A small action helps.', 'small action\naction'), [
    { text: 'A ', marked: false },
    { text: 'small action', marked: true },
    { text: ' helps.', marked: false },
  ]);
  assert.deepEqual(highlightEvidence('<script>literal</script>', 'missing'), [
    { text: '<script>literal</script>', marked: false },
  ]);
});

test('deleting questions prunes groups and verification references without losing remaining drafts', () => {
  const exam = fixture();
  exam.qualityWarnings = [warning(ids[0]), warning(ids[2], 'remaining-warning')];
  const canonical = toExamV2(exam);
  canonical.questions[1] = { ...canonical.questions[0], id: ids[1], number: 19 };
  canonical.groups = [
    {
      id: 'long-group',
      passageId: canonical.questions[0].passageId!,
      questionIds: ids.slice(0, 2),
      instruction: '직접 쓴 묶음',
    },
  ];
  canonical.verification = canonical.questions.map((q, index) => ({
    questionId: q.id,
    index,
    verdict: 'pass',
    votes: [],
    agreed: true,
    reasons: [],
  }));
  const view = toExamView(canonical);
  view.questions[2].prompt = '';
  const next = deleteQuestions(view, [ids[0]]);
  assert.equal(next.questions[1].prompt, '');
  assert.deepEqual(next.sourceV2?.groups[0].questionIds, [ids[1]]);
  assert.deepEqual(
    next.verification?.map((v) => [v.questionId, v.index]),
    [
      [ids[1], 0],
      [ids[2], 1],
    ],
  );
  assert.ok(next.qualityWarnings?.some((w) => w.id === 'remaining-warning'));
  assert.ok(next.qualityWarnings?.every((w) => next.questions.some((q) => q.id === w.questionId)));
  assert.equal(canExport(next), false);
  assert.throws(() => deleteQuestions(view, ids), /하나/);
});

test('regeneration expands a long group, uses canonical parser and merges actual Mock output atomically', async () => {
  const exam = toExamV2(fixture());
  exam.questions[1] = { ...exam.questions[0], id: ids[1], number: 19 };
  exam.groups = [
    {
      id: 'long-group',
      passageId: exam.questions[0].passageId!,
      questionIds: ids.slice(0, 2),
      instruction: '직접 쓴 묶음',
    },
  ];
  exam.questions.forEach((q) => {
    q.reviewed = true;
  });
  exam.qualityWarnings = [{ ...warning(ids[0]), acknowledgedAt: new Date().toISOString() }];
  const view = toExamView(exam);
  const request = buildRegenerationRequest(view, [ids[1]]);
  assert.deepEqual(
    request.slots.map((slot) => slot.id),
    ids.slice(0, 2),
  );
  assert.equal(parseGenerationInput(request).canonical, true);
  let generated;
  for await (const event of new MockGenerator().generate(parseGenerationInput(request).request, {}))
    if (event.type === 'done') generated = event.exam;
  assert.ok(generated);
  const next = mergeRegeneration(view, toExamView(generated), [ids[1]]);
  assert.deepEqual(
    next.questions.map((q) => q.id),
    ids,
  );
  assert.equal(next.questions[0].reviewed, false);
  assert.equal(next.questions[1].reviewed, false);
  assert.deepEqual(next.questions[2], view.questions[2]);
  assert.equal(next.qualityWarnings?.find((w) => w.id === 'warning-1')?.acknowledgedAt, null);
  assert.equal(canExport(next), false);
  assert.doesNotThrow(() => toExamV2(next));
  assert.throws(
    () => mergeRegeneration(view, { ...toExamView(generated), questions: [] }, [ids[1]]),
    /모두/,
  );
});

test('UI preferences have fresh defaults and strict validation without private content fields', () => {
  const first = createReviewPrefs();
  first.selectedIds.push(ids[0]);
  assert.deepEqual(createReviewPrefs().selectedIds, []);
  assert.equal(
    workspaceUiSchema.safeParse({ review: { [crypto.randomUUID()]: first }, print: {} }).success,
    true,
  );
  assert.equal(
    workspaceUiSchema.safeParse({ review: {}, print: {}, passage: 'private' }).success,
    false,
  );
});

test('modified unreviewed answers require human verification and cannot be bulk reviewed', () => {
  const exam = fixture();
  const prefs = { ...createReviewPrefs(), modifiedIds: [ids[0]], status: 'verification' as const };
  assert.deepEqual(
    filterQuestions(exam, prefs).map((q) => q.id),
    [ids[0]],
  );
  assert.equal(reviewStats(exam, prefs.modifiedIds).verification, 1);
  assert.deepEqual(eligibleReviewIds(exam, ids, prefs.modifiedIds), ids.slice(1));
  exam.questions[0].reviewed = true;
  assert.deepEqual(filterQuestions(exam, prefs), []);
});

async function generateSelection(exam: Exam, selected: string[], partial = false) {
  const input = parseGenerationInput(buildRegenerationRequest(exam, selected)).request;
  for await (const event of new MockGenerator(
    partial ? { scenario: 'partial-failure' } : {},
  ).generate(input, {}))
    if (event.type === 'done') return toExamView(event.exam);
  throw new Error('Synthetic generation returned no result');
}

test('Mock regeneration followed by deletion retains effective numbers and canonical draft roundtrips', async () => {
  const exam = createSampleExam();
  const regenerated = mergeRegeneration(
    exam,
    await generateSelection(exam, [exam.questions[1].id]),
    [exam.questions[1].id],
  );
  const next = deleteQuestions(regenerated, [regenerated.questions[0].id]);
  assert.doesNotThrow(() => toExamV2(next));
  const { readExamDraft } = await import('../lib/exam.ts');
  assert.doesNotThrow(() => readExamDraft(next));
  assert.deepEqual(
    toExamV2(next).questions.map((q) => q.number),
    [2, 3, 4, 5, 6],
  );
  assert.deepEqual(
    next.questions.map((q) => q.sourceV2?.question),
    next.sourceV2?.questions,
  );
});

test('edited answer retains durable human review protection after canonical save and reopen without UI prefs', async () => {
  const canonical = toExamV2(fixture());
  canonical.questions[0].verification = { verdict: 'pass', agreed: true, votes: [], reasons: [] };
  const original = toExamView(canonical);
  const mutations = await import('../lib/review/mutations.ts');
  assert.equal(typeof mutations.editQuestion, 'function');
  const edited = mutations.editQuestion(original, ids[0], { answer: '4' });
  const reopened = toExamView(toExamV2(edited));
  const prefs = createReviewPrefs();
  assert.equal(reopened.questions[0].answer, '4');
  assert.deepEqual(reopened.questions[0].verification, original.questions[0].verification);
  assert.ok(!eligibleReviewIds(reopened, ids).includes(ids[0]));
  assert.equal(reviewStats(reopened).verification, 1);
  assert.deepEqual(
    filterQuestions(reopened, { ...prefs, status: 'verification' }).map((q) => q.id),
    [ids[0]],
  );
  assert.deepEqual(
    filterQuestions(reopened, { ...prefs, status: 'modified' }).map((q) => q.id),
    [ids[0]],
  );
});

test('deleting the omission-warning anchor preserves complete partial-Mock details in the saved exam', async () => {
  const exam = createSampleExam();
  exam.questions = exam.questions.slice(0, 4);
  const partial = await generateSelection(
    exam,
    exam.questions.map((q) => q.id),
    true,
  );
  const omission = partial.qualityWarnings!.find((w) => w.reason.startsWith('생성 누락 '))!;
  assert.ok(omission);
  omission.acknowledgedAt = new Date().toISOString();
  const next = deleteQuestions(partial, [omission.questionId]);
  const saved = toExamV2(next);
  assert.deepEqual(
    saved.qualityWarnings!.find((w) => w.id === omission.id),
    { ...omission, questionId: next.questions[0].id, acknowledgedAt: null },
  );
  assert.equal(canExport(next), false);
});

test('deleting a question also preserves display numbers in the unconverted legacy sample', () => {
  const exam = createSampleExam();
  const next = deleteQuestions(exam, [exam.questions[0].id]);
  assert.deepEqual(
    next.questions.map((q) => q.number),
    [2, 3, 4, 5, 6],
  );
  assert.deepEqual(
    toExamV2(next).questions.map((q) => q.number),
    [2, 3, 4, 5, 6],
  );
});

test('exam-only failed audit prevents bulk completion and survives an unrelated Mock regeneration', async () => {
  const exam = toExamV2(fixture());
  exam.verification = [
    {
      questionId: ids[0],
      index: 0,
      verdict: 'fail',
      votes: [],
      agreed: false,
      reasons: ['합성 풀이 실패'],
    },
  ];
  const view = toExamView(exam);
  assert.equal(reviewStats(view).verification, 1);
  assert.deepEqual(
    filterQuestions(view, { ...createReviewPrefs(), status: 'verification' }).map((q) => q.id),
    [ids[0]],
  );
  assert.deepEqual(eligibleReviewIds(view, ids), ids.slice(1));
  const next = mergeRegeneration(view, await generateSelection(view, [ids[1]]), [ids[1]]);
  assert.deepEqual(
    toExamV2(next).verification?.find((v) => v.questionId === ids[0]),
    exam.verification[0],
  );
});

test('repeated Mock regeneration keeps one copy of each warning, original IDs and durable modified state', async () => {
  const exam = fixture();
  const once = mergeRegeneration(exam, await generateSelection(exam, [ids[0]]), [ids[0]]);
  once.qualityWarnings!.forEach((w) => {
    w.acknowledgedAt = new Date().toISOString();
  });
  const twice = mergeRegeneration(once, await generateSelection(once, [ids[0]]), [ids[0]]);
  assert.equal(twice.qualityWarnings!.length, once.qualityWarnings!.length);
  assert.deepEqual(
    twice.qualityWarnings!.map((w) => w.id).sort(),
    once.qualityWarnings!.map((w) => w.id).sort(),
  );
  assert.ok(twice.qualityWarnings!.every((w) => w.acknowledgedAt === null));
  const reopened = toExamView(toExamV2(twice));
  assert.deepEqual(
    filterQuestions(reopened, { ...createReviewPrefs(), status: 'modified' }).map((q) => q.id),
    [ids[0]],
  );
});
