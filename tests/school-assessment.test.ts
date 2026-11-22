import assert from 'node:assert/strict';
import { test } from 'node:test';
import { canExportV2 } from '../lib/domain/exam-v2.ts';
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
