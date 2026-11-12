import test from 'node:test';
import assert from 'node:assert/strict';
import { createSampleExam } from '../lib/sample.ts';
import { canExport, validQuestion } from '../lib/exam.ts';
import { toExamV2 } from '../lib/domain/legacy.ts';
import { toExamView, readExamDraft } from '../lib/domain/exam-view.ts';
import { renderSegments } from '../lib/domain/legacy-segments.ts';
import { examV2Schema } from '../lib/domain/exam-v2.ts';
import { examFixture } from './fixtures/exam-v2.ts';
import { nativeTypeIds, questionFixture } from './fixtures/question-v2.ts';

test('unfinished legacy and native drafts reopen without bypassing save validation', () => {
  for (const value of [createSampleExam(), toExamView(examFixture())]) {
    const draft = {
      ...value,
      title: '',
      questions: value.questions.map((q, i) => (i ? q : { ...q, prompt: '' })),
    };
    const restored = readExamDraft(draft);
    assert.deepEqual(restored, draft);
    assert.equal(canExport(restored), false);
    assert.throws(() => toExamV2(restored));
    const repaired = {
      ...restored,
      title: '교사의 초안',
      questions: restored.questions.map((q) => ({
        ...q,
        prompt: q.prompt || '적절한 답을 고르시오.',
      })),
    };
    assert.equal(toExamV2(repaired).schemaVersion, 2);
  }
});

test('long native passages survive the compatibility view', () => {
  const exam = examFixture();
  exam.passages[0].segments = [{ text: 'A'.repeat(13000) }];
  const canonical = examV2Schema.parse(exam);
  assert.deepEqual(toExamV2(toExamView(canonical)), canonical);
});

test('the six-question legacy sample migrates deterministically and keeps its displayed contents', () => {
  const sample = createSampleExam();
  const migrated = toExamV2(sample);
  assert.equal(migrated.schemaVersion, 2);
  assert.deepEqual(toExamV2(sample), migrated);
  assert.deepEqual(
    migrated.questions.map((q) => q.typeId),
    Array(6).fill('legacy'),
  );
  assert.equal(examV2Schema.safeParse(migrated).success, true);
  const view = toExamView(migrated);
  assert.equal(view.passage, sample.passage);
  for (const [index, question] of sample.questions.entries()) {
    for (const key of [
      'id',
      'type',
      'prompt',
      'passage',
      'choices',
      'answer',
      'explanation',
      'evidence',
      'reviewed',
    ] as const)
      assert.deepEqual(view.questions[index][key], question[key]);
    const stored = migrated.questions[index];
    const passage = migrated.passages.find((p) => p.id === stored.passageId)!;
    assert.equal(renderSegments(passage.segments), question.passage);
    assert.ok(passage.segments.every((segment) => !/[①②③④⑤]|\([A-Ea-e]\)/.test(segment.text)));
  }
  assert.deepEqual(toExamV2(view), migrated);
  assert.equal(JSON.stringify(migrated).includes('sourceV2'), false);
});

test('all native structured questions survive the flat view without dropping fields', () => {
  const value = {
    ...examFixture(),
    questions: nativeTypeIds.map((typeId) => questionFixture(typeId)),
  };
  const native = examV2Schema.parse(value);
  assert.deepEqual(toExamV2(toExamView(native)), native);
  const view = toExamView(native);
  assert.ok(view.questions.every(validQuestion));
  assert.equal(view.questions[0].number, 18);
});

test('supported edits retain metadata and cannot reuse review or warning completion implicitly', () => {
  const sample = createSampleExam();
  const warning = {
    id: crypto.randomUUID(),
    questionId: sample.questions[0].id,
    reason: '확인',
    evidence: '합성',
    acknowledgedAt: '2026-11-12T00:00:00.000Z',
  };
  const initial = toExamV2({
    ...sample,
    questions: sample.questions.map((q) => ({ ...q, reviewed: true })),
    qualityWarnings: [warning],
    provenance: { origin: 'teacher' },
  });
  const view = toExamView(initial);
  const edited = {
    ...view,
    questions: view.questions.map((q, i) =>
      i
        ? q
        : {
            ...q,
            prompt: '교사가 바꾼 발문',
            passage: 'Teams listen and share tools.',
            reviewed: false,
          },
    ),
    qualityWarnings: [{ ...warning, acknowledgedAt: null }],
  };
  const saved = toExamV2(edited);
  assert.equal(saved.questions[0].stem, '교사가 바꾼 발문');
  assert.equal(saved.provenance?.origin, 'teacher');
  assert.equal(canExport(edited), false);
  assert.equal(toExamView(saved).questions[0].passage, 'Teams listen and share tools.');
  const done = {
    ...edited,
    questions: edited.questions.map((q) => ({ ...q, reviewed: true })),
    qualityWarnings: [warning],
  };
  assert.equal(canExport(done), true);
});

test('native structural body edits fail closed while ordinary field edits preserve structure', () => {
  const native = examV2Schema.parse({
    ...examFixture(),
    questions: [{ ...questionFixture('summary'), reviewed: true }],
  });
  const view = toExamView(native);
  const changed = {
    ...view,
    questions: [{ ...view.questions[0], prompt: '새 요약 발문', explanation: '새 설명' }],
  };
  assert.deepEqual(toExamV2(changed).questions[0].data, native.questions[0].data);
  const bad = {
    ...changed,
    questions: [{ ...changed.questions[0], passage: 'Flat text loses structured blanks.' }],
  };
  assert.equal(validQuestion(bad.questions[0]), false);
  assert.equal(canExport(bad), false);
  assert.throws(() => toExamV2(bad));
});

test('legacy empty global source and sixty distinct question sources remain representable', () => {
  const sample = createSampleExam();
  const many = {
    ...sample,
    questions: Array.from({ length: 60 }, (_, index) => ({
      ...sample.questions[0],
      id: crypto.randomUUID(),
      passage: `Own synthetic source ${index}.`,
    })),
  };
  const migrated = toExamV2(many);
  assert.equal(migrated.questions.length, 60);
  assert.equal(migrated.passages.length, 61);
  const empty = toExamV2({ ...sample, passage: '' });
  assert.equal(toExamView(empty).passage, '');
});

test('legacy and native verification, provenance and standard codes survive save-ready conversion', () => {
  const sample = createSampleExam();
  const verification = {
    index: 0,
    questionId: sample.questions[0].id,
    verdict: 'review',
    votes: [{ kind: 'choice', chosen: null, validOptions: [] }],
    agreed: false,
    reasons: ['합성 사유'],
  };
  const value = {
    ...sample,
    verification: [verification],
    provenance: { origin: 'teacher' },
    questions: sample.questions.map((q) => ({ ...q, standardCodes: ['OWN-01'] })),
  };
  const migrated = toExamV2(value);
  assert.deepEqual(migrated.verification, [verification]);
  assert.deepEqual(toExamV2(toExamView(migrated)), migrated);
  assert.deepEqual(migrated.questions[0].standardCodes, ['OWN-01']);
});
