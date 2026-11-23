import assert from 'node:assert/strict';
import { test } from 'node:test';
import { canExportV2 } from '../lib/domain/exam-v2.ts';
import { canExport, toExamV2, toExamView, validQuestion, type Exam } from '../lib/exam.ts';
import { editQuestion } from '../lib/review/mutations.ts';
import { createSchoolAssessmentExam, parseSchoolAssessment } from '../lib/school/assessment.ts';

const evidence = 'Students tested different materials to reduce noise in the workshop.';
function input() {
  return {
    version: 1,
    title: '교실 영어 내신 연습',
    passages: [
      {
        label: '지문 1',
        text: evidence + ' They compared the results and selected a quieter material.',
        questions: [
          {
            type: 'short',
            stem: '실험의 목적을 가리키는 연속된 영어 어구를 쓰시오.',
            answer: 'reduce noise',
            explanation: '소음을 줄이는 목적을 먼저 제시한다.',
            evidence: [evidence],
            rubric: [{ points: 2, criterion: '두 단어를 정확히 쓰면 2점.' }],
          },
          {
            type: 'written',
            stem: '학생들이 여러 재료를 비교한 목적과 결과를 영어로 쓰시오.',
            answer:
              'The students tested different materials to reduce noise and chose a quieter material.',
            explanation: '첫 문장은 목적을, 둘째 문장은 선택 결과를 설명한다.',
            evidence: [evidence, 'They compared the results and selected a quieter material.'],
            wordRange: { min: 10, max: 18 },
            requiredWords: ['reduce', 'chose'],
            rubric: [
              { points: 1, criterion: '소음을 줄이려는 목적을 제시함.' },
              { points: 1, criterion: '더 조용한 재료를 선택했음을 설명함.' },
              { points: 1, criterion: '영작 조건을 모두 충족함.' },
            ],
          },
        ],
      },
    ],
  };
}

function fullInput(counts = [20, 20, 20]) {
  const sample = input();
  return {
    ...sample,
    passages: counts.map((count, index) => ({
      ...sample.passages[0],
      label: `지문 ${index + 1}`,
      questions: Array.from({ length: count }, (_, questionIndex) => {
        const question = sample.passages[0].questions[questionIndex % 2];
        return { ...question, stem: `${questionIndex + 1}. ${question.stem}` };
      }),
    })),
  };
}

test('three passages of twenty questions open as a single ordered, unreviewed draft', () => {
  const input = fullInput();
  const bundle = parseSchoolAssessment(JSON.stringify(input));
  const exam = createSchoolAssessmentExam(bundle);
  assert.equal(exam.questions.length, 60);
  assert.deepEqual(
    exam.questions.map(({ stem }) => stem),
    input.passages.flatMap(({ questions }) => questions.map(({ stem }) => stem)),
  );
  for (const [index, group] of exam.groups.entries()) {
    assert.equal(group.passageId, exam.passages[index].id);
    assert.deepEqual(
      group.questionIds,
      exam.questions.slice(index * 20, (index + 1) * 20).map(({ id }) => id),
    );
  }
  assert.ok(exam.questions.every(({ reviewed }) => !reviewed));
  assert.equal(canExportV2(exam), false);
});

test('individual passage and total assessment limits report which count to reduce', () => {
  assert.throws(() => parseSchoolAssessment(JSON.stringify(fullInput([20, 21]))), /지문 2.*20문항/);
  assert.throws(
    () => parseSchoolAssessment(JSON.stringify(fullInput([20, 20, 20, 1]))),
    /시험지 한 부에 60문항/,
  );
});

test('an authored package preserves the whole source and opens as unreviewed typed items', () => {
  const source = input();
  const bundle = parseSchoolAssessment(JSON.stringify(source));
  const exam = createSchoolAssessmentExam(bundle);
  assert.equal(exam.passages[0].segments[0].text, source.passages[0].text);
  assert.equal(exam.groups[0].questionIds.length, 2);
  assert.deepEqual(
    exam.questions.map((q) => q.reviewed),
    [false, false],
  );
  assert.deepEqual(
    exam.questions.map((q) => q.typeId === 'legacy' && q.assessment?.kind),
    ['short', 'written'],
  );
  assert.equal(exam.questions[0].evidence[0].start, 0);
  assert.equal(canExportV2(exam), false);
});

test('validation rejects invented evidence, a non-extractive short answer and missing writing constraints', () => {
  const invalidEvidence = input();
  invalidEvidence.passages[0].questions[0].evidence = ['Invented quotation'];
  assert.throws(() => parseSchoolAssessment(JSON.stringify(invalidEvidence)), /원문/);
  const invalidAnswer = input();
  invalidAnswer.passages[0].questions[0].answer = 'controlling temperature';
  assert.throws(() => parseSchoolAssessment(JSON.stringify(invalidAnswer)), /단답형/);
  const invalidWriting = input();
  invalidWriting.passages[0].questions[1].requiredWords = ['absent'];
  assert.throws(() => parseSchoolAssessment(JSON.stringify(invalidWriting)), /필수/);
  const invalidLanguage = input();
  invalidLanguage.passages[0].questions[1].answer += ' 영작';
  assert.throws(() => parseSchoolAssessment(JSON.stringify(invalidLanguage)), /한 문장/);
  const invalidRubric = input();
  invalidRubric.passages[0].questions[1].rubric[0].points = 2;
  assert.throws(() => parseSchoolAssessment(JSON.stringify(invalidRubric)), /배점/);
  assert.throws(() => parseSchoolAssessment('x'.repeat(262_145)), /256KB/);
});

test('a marked source and evidence that includes the mark retain their original text', () => {
  const bundle = input();
  const passage = bundle.passages[0];
  passage.text = '(A) ' + passage.text;
  passage.questions[0].evidence = ['(A) ' + evidence];
  const exam = toExamView(
    createSchoolAssessmentExam(parseSchoolAssessment(JSON.stringify(bundle))),
  );
  assert.equal(exam.questions[0].passage, passage.text);
  assert.equal(exam.questions[0].evidence, '(A) ' + evidence);
  assert.equal(validQuestion(exam.questions[0]), true);
});

test('a short answer cannot skip a number inside the quoted phrase', () => {
  const bundle = input();
  const passage = bundle.passages[0];
  const altered = evidence.replace('reduce noise', 'reduce 20 noise');
  passage.text = passage.text.replace(evidence, altered);
  for (const question of passage.questions) question.evidence[0] = altered;
  assert.throws(() => parseSchoolAssessment(JSON.stringify(bundle)), /연속/);
});

function assessedDraft() {
  return toExamView(createSchoolAssessmentExam(parseSchoolAssessment(JSON.stringify(input()))));
}

function finishReview(exam: Exam) {
  return {
    ...exam,
    questions: exam.questions.map((question) => ({ ...question, reviewed: true })),
    qualityWarnings: exam.qualityWarnings?.map((warning) => ({
      ...warning,
      acknowledgedAt: '2026-11-22T12:00:00.000Z',
    })),
  };
}

test('imported shared source cannot be replaced on one question during review', () => {
  const exam = assessedDraft();
  const [short] = exam.questions;
  const edited = editQuestion(exam, short.id, { passage: 'New introduction. ' + short.passage });
  assert.equal(validQuestion(edited.questions[0]), false);
  assert.equal(canExport(finishReview(edited)), false);
});

test('edited sample answers must still meet the original printed conditions', () => {
  const exam = assessedDraft();
  const [short, written] = exam.questions;
  for (const [question, answer] of [
    [short, 'noise'],
    [short, 'unrelated text'],
    [written, 'No.'],
    [written, written.answer.replace('chose', 'selected')],
  ] as const) {
    const edited = editQuestion(exam, question.id, { answer });
    assert.equal(validQuestion(edited.questions.find(({ id }) => id === question.id)!), false);
    assert.equal(canExport(finishReview(edited)), false);
  }
  const corrected = editQuestion(exam, written.id, {
    answer: 'The students tested different materials to reduce noise and chose the quieter option.',
  });
  assert.equal(canExport(finishReview(corrected)), true);
  const canonical = toExamV2(finishReview(corrected));
  canonical.questions[1].answer = 'No.';
  assert.equal(canExportV2(canonical), false);
});

test('edited evidence is re-anchored to the original passage', () => {
  const exam = assessedDraft();
  const [short] = exam.questions;
  const invented = editQuestion(exam, short.id, { evidence: 'This never appeared in the source.' });
  assert.equal(validQuestion(invented.questions[0]), false);
  assert.equal(canExport(finishReview(invented)), false);

  const corrected = editQuestion(exam, short.id, { evidence: 'to reduce noise in the workshop.' });
  const canonical = toExamV2(finishReview(corrected));
  assert.equal(canonical.questions[0].evidence[0].start, 36);
  assert.equal(canExportV2(canonical), true);
  canonical.questions[0].evidence = [{ quote: 'We reduce noise when the workshop is empty.' }];
  assert.equal(canExportV2(canonical), false);
});
