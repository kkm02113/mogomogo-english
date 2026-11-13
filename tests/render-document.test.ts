import assert from 'node:assert/strict';
import test from 'node:test';
import { examV2Schema, type ExamV2 } from '../lib/domain/exam-v2.ts';
import { legacyTypes } from '../lib/question-types/common.ts';
import { examFixture } from './fixtures/exam-v2.ts';
import { nativeTypeIds, questionFixture } from './fixtures/question-v2.ts';
import { defaultLayoutProfile } from '../lib/render/defaults.ts';
import { prepareRenderDocument } from '../lib/render/document.ts';
import type { RenderDocument } from '../lib/render/types.ts';

const text = (document: RenderDocument) =>
  document.blocks
    .flatMap((block) => block.paragraphs)
    .flatMap((paragraph) => paragraph.runs.map((run) => run.text))
    .join('\n');
const profile = () => defaultLayoutProfile(examFixture().settings as ExamV2['settings']);
function allTypes() {
  const base = examFixture();
  const native = nativeTypeIds.map((typeId) => questionFixture(typeId));
  const legacy = legacyTypes.map((legacyType) => ({
    ...questionFixture(),
    id: `legacy-${legacyType}`,
    typeId: 'legacy',
    legacyType,
    choices: ['bracket', 'writing'].includes(legacyType) ? [] : questionFixture().choices,
    answer: ['bracket', 'writing'].includes(legacyType) ? 'SECRET_FREE_ANSWER' : '1',
  }));
  return examV2Schema.parse({
    ...base,
    questions: [...native, ...legacy].map((question) => ({
      ...question,
      reviewed: true,
      explanation: 'SECRET_EXPLANATION',
      evidence: [{ quote: 'SECRET_EVIDENCE' }],
      glosses: [{ term: 'team', meaning: '팀' }],
    })),
  });
}

test('native20 plus legacy6 retain structure, marks, blanks and literal code as text', () => {
  const exam = allTypes();
  exam.questions[0].stem = '#read("/secret"); <script>literal</script>';
  const document = prepareRenderDocument(exam, 'student', profile());
  assert.equal(document.blocks.length, 26);
  assert.equal(
    document.blocks.flatMap((b) => b.paragraphs).filter((p) => p.role === 'stem').length,
    26,
  );
  for (const role of ['given', 'part', 'summary', 'choice', 'gloss'])
    assert.ok(document.blocks.some((b) => b.paragraphs.some((p) => p.role === role)));
  const runs = document.blocks.flatMap((b) => b.paragraphs).flatMap((p) => p.runs);
  assert.ok(runs.some((run) => run.underline));
  assert.ok(runs.some((run) => run.blank));
  assert.match(text(document), /①/);
  assert.match(text(document), /\(a\)/);
  assert.match(text(document), /\(A\)/);
  assert.ok(text(document).includes(exam.questions[0].stem));
});

test('student strips all answer data, teacher includes it and key uses canonical numbers', () => {
  const exam = allTypes();
  exam.settings.startNumber = 41;
  exam.questions[2].number = 90;
  const student = prepareRenderDocument(exam, 'student', profile());
  assert.deepEqual(student.answers, []);
  assert.doesNotMatch(JSON.stringify(student), /SECRET_(FREE_ANSWER|EXPLANATION|EVIDENCE)/);
  const teacher = prepareRenderDocument(exam, 'teacher', profile());
  for (const secret of ['SECRET_FREE_ANSWER', 'SECRET_EXPLANATION', 'SECRET_EVIDENCE', 'team'])
    assert.ok(text(teacher).includes(secret));
  const key = prepareRenderDocument(exam, 'answer-key', profile());
  assert.equal(key.answers.length, 26);
  assert.deepEqual(
    key.answers.slice(0, 3).map((item) => item.number),
    [41, 42, 90],
  );
  assert.ok(
    key.blocks.length === 0 ||
      key.blocks.every((b) => b.paragraphs.every((p) => p.role === 'answer')),
  );
  assert.equal(student.headerValues.academyName, exam.settings.academyName);
  assert.equal(student.headerValues.subject, '영어');
});

test('groups share only identical plain bodies and preserve overrides, given, parts, summaries', () => {
  const base = examFixture();
  const shared = [{ text: 'Shared plain passage.' }];
  const questions = [
    questionFixture('topic'),
    questionFixture('title'),
    questionFixture('insertion'),
    questionFixture('order'),
    questionFixture('summary'),
    questionFixture('implied_meaning'),
  ].map((q, i) => ({ ...q, id: `q${i}`, segments: i === 0 || i === 4 ? shared : q.segments }));
  const exam = examV2Schema.parse({
    ...base,
    passages: [{ id: 'p1', segments: shared }],
    questions,
    groups: [
      {
        id: 'g',
        passageId: 'p1',
        questionIds: questions.map((q) => q.id).reverse(),
        instruction: '함께 읽고 답하세요.',
      },
    ],
  });
  const document = prepareRenderDocument(exam, 'student', profile());
  assert.equal((text(document).match(/Shared plain passage\./g) || []).length, 1);
  assert.equal(document.blocks.length, 1);
  assert.equal(document.blocks[0].group, true);
  assert.deepEqual(
    document.blocks[0].paragraphs.filter((p) => p.role === 'stem').map((p) => p.number),
    [18, 19, 20, 21, 22, 23],
  );
  for (const role of ['group', 'given', 'part', 'summary'])
    assert.ok(document.blocks[0].paragraphs.some((p) => p.role === role));
  assert.ok(document.blocks[0].paragraphs.some((p) => p.runs.some((r) => r.underline)));
  assert.ok(text(document).includes('Another team listens.'));
  assert.ok(text(document).includes('Teams share useful ideas.'));
});

test('interleaved group membership never reorders questions or duplicates shared content', () => {
  const base = examFixture(3);
  const shared = [{ text: 'Unique shared body.' }];
  const exam = examV2Schema.parse({
    ...base,
    passages: [{ id: 'p1', segments: shared }],
    questions: base.questions.map((q) => ({ ...q, passageId: 'p1', segments: shared })),
    groups: [
      { id: 'g', passageId: 'p1', questionIds: ['q3', 'q1'], instruction: '둘을 읽으세요.' },
    ],
  });
  const document = prepareRenderDocument(exam, 'student', profile());
  assert.deepEqual(
    document.blocks
      .flatMap((b) => b.paragraphs)
      .filter((p) => p.role === 'stem')
      .map((p) => p.number),
    [18, 19, 20],
  );
  assert.equal((text(document).match(/Unique shared body\./g) || []).length, 2);
});

test('rejects institution branding in print metadata while preserving literal question content', () => {
  const exam = allTypes();
  assert.throws(() =>
    prepareRenderDocument({ ...exam, title: '교육청 공식 시험' }, 'student', profile()),
  );
  assert.throws(() =>
    prepareRenderDocument(
      { ...exam, settings: { ...exam.settings, academyName: '평가원' } },
      'student',
      profile(),
    ),
  );
  exam.questions[0].stem = '이 글에서 교육청이라는 단어를 찾으세요.';
  assert.ok(
    text(prepareRenderDocument(exam, 'student', profile())).includes(exam.questions[0].stem),
  );
});

test('retains part content even on compatible non-order questions', () => {
  const base = examFixture();
  const exam = examV2Schema.parse({
    ...base,
    questions: [
      {
        ...base.questions[0],
        parts: [{ label: 'A', segments: [{ text: 'Distinct compatible part.' }] }],
      },
    ],
  });
  const document = prepareRenderDocument(exam, 'student', profile());
  assert.ok(text(document).includes('Distinct compatible part.'));
  assert.ok(text(document).includes('Teams share useful ideas.'));
});
