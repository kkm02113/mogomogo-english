import assert from 'node:assert/strict';
import test from 'node:test';
import { questionSchema } from '../lib/question-types/index.ts';
import { canExportV2, examV2Schema } from '../lib/domain/exam-v2.ts';
import { questionEvidenceText } from '../lib/domain/question-body.ts';
import { toExamV2, toExamView } from '../lib/exam.ts';
import { parseGenerationInput } from '../lib/generation/api-input.ts';
import { MockGenerator } from '../lib/generation/pipeline.ts';
import { displayedBody } from '../lib/generation/verify/display.ts';
import { createMockDraft } from '../lib/mock-exam/draft.ts';
import { buildMockRequest } from '../lib/mock-exam/request.ts';
import { readingView } from '../lib/review/reading.ts';

const chartQuestion = {
  id: 'chart',
  typeId: 'chart',
  number: 25,
  points: 2,
  stem: '다음 도표의 내용과 일치하지 않는 것은?',
  choices: ['One', 'Two', 'Three', 'Four', 'Five'],
  answer: 1,
  explanation: '합성 해설입니다.',
  evidence: [{ quote: 'Library visits' }],
  reviewed: false,
  data: {
    chart: {
      title: 'Library visits',
      unit: 'visits',
      rows: [
        { label: 'June', value: 20 },
        { label: 'July', value: 30 },
      ],
    },
  },
};
const noticeQuestion = {
  ...chartQuestion,
  id: 'notice',
  number: 27,
  typeId: 'notice_mismatch',
  data: {
    notice: {
      title: 'Repair workshop',
      items: [
        { label: 'Day', value: 'Saturday' },
        { label: 'Room', value: 'Maple Room' },
      ],
    },
  },
};

test('chart and both notice types preserve their structured source', () => {
  for (const input of [
    chartQuestion,
    noticeQuestion,
    { ...noticeQuestion, typeId: 'notice_match' },
  ]) {
    const output = questionSchema.parse(input);
    assert.deepEqual(output.data, input.data);
    assert.equal(output.segments, undefined);
  }
});

test('a visual source rejects other type data, duplicate labels and markup fields', () => {
  for (const input of [
    { ...chartQuestion, data: noticeQuestion.data },
    { ...noticeQuestion, data: chartQuestion.data },
    { ...chartQuestion, data: { chart: { ...chartQuestion.data.chart, svg: '<svg/>' } } },
    { ...chartQuestion, segments: [{ text: 'An invisible source' }] },
    {
      ...chartQuestion,
      data: {
        chart: {
          ...chartQuestion.data.chart,
          rows: [
            { label: 'June', value: 1 },
            { label: ' June ', value: 2 },
          ],
        },
      },
    },
    {
      ...noticeQuestion,
      data: {
        notice: {
          ...noticeQuestion.data.notice,
          items: [
            { label: 'Day', value: '' },
            { label: 'Room', value: 'Room A' },
          ],
        },
      },
    },
  ])
    assert.equal(questionSchema.safeParse(input).success, false);
});

test('the complete Mock reading exam carries visible data through evidence, review and save', async () => {
  const seed =
    'The synthetic teacher source contains a room for quiet reading and a separate place where visitors can plan new activities with their classmates. The teacher gives everyone time to discuss each idea and explain how it can help people in the neighborhood. All students then compare their work with the group before they choose one example.';
  const { request } = parseGenerationInput(
    buildMockRequest(createMockDraft(seed), '모의고사 합성 검증', '보통'),
  );
  const events = await Array.fromAsync(new MockGenerator().generate(request));
  const done = events.find((event) => event.type === 'done');
  assert.ok(done);
  assert.equal(done.partial, false);
  const { exam } = done;
  assert.deepEqual(
    exam.questions.map((q) => q.number),
    Array.from({ length: 28 }, (_, i) => i + 18),
  );
  assert.equal(
    exam.questions.reduce((sum, q) => sum + q.points, 0),
    63,
  );

  const view = toExamView(exam);
  assert.equal(canExportV2(exam), false);
  for (const [number, type] of [
    [25, 'chart'],
    [27, 'notice_mismatch'],
    [28, 'notice_match'],
  ] as const) {
    const original = exam.questions.find((q) => q.number === number)!;
    const displayed = view.questions.find((q) => q.number === number)!;
    const source = request.passages.find((p) => p.id === original.passageId)!;
    assert.equal(original.typeId, type);
    assert.ok(original.data);
    assert.ok(source);
    const expectedBody = questionEvidenceText(original, source);
    assert.equal(displayed.passage, expectedBody);
    assert.deepEqual(displayedBody(original, source), [{ text: expectedBody }]);
    assert.doesNotMatch(expectedBody, /synthetic teacher source/);
    const reading = readingView(displayed);
    assert.equal(reading.found, true);
    assert.ok(
      reading.visual?.rows.some(
        (row) => row.label.some((run) => run.marked) && row.value.some((run) => run.marked),
      ),
    );
    assert.equal(original.verification?.verdict, 'pass');
    const evidence = original.evidence[0];
    assert.equal(expectedBody.slice(evidence.start, evidence.end), evidence.quote);

    const incorrectEvidence = {
      ...original,
      evidence: [{ quote: seed.slice(0, 10), start: 0, end: 10 }],
    };
    assert.equal(
      examV2Schema.safeParse({
        ...exam,
        questions: exam.questions.map((q) => (q.id === original.id ? incorrectEvidence : q)),
      }).success,
      false,
    );
  }

  const saved = toExamV2(view);
  assert.deepEqual(
    saved.questions.map((q) => q.data),
    exam.questions.map((q) => q.data),
  );
  const reviewed = {
    ...saved,
    questions: saved.questions.map((q) => ({ ...q, reviewed: true })),
    qualityWarnings: saved.qualityWarnings?.map((warning) => ({
      ...warning,
      acknowledgedAt: '2026-11-19T00:00:00.000Z',
    })),
  };
  assert.equal(canExportV2(reviewed), true);
});
