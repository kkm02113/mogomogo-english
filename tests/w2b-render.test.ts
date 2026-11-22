import assert from 'node:assert/strict';
import test from 'node:test';
import { DOMMatrix, ImageData, Path2D } from '@napi-rs/canvas';
import { readTextPdf, type TextPdfDocument } from '../lib/format-import/text-pdf.ts';
import { prepareRenderDocument } from '../lib/render/document.ts';
import { defaultLayoutProfile } from '../lib/render/defaults.ts';
import { examV2Schema } from '../lib/domain/exam-v2.ts';
import { renderExamPdf } from '../lib/render/server.ts';
import { examFixture } from './fixtures/exam-v2.ts';

Object.assign(globalThis, { DOMMatrix, ImageData, Path2D });

const dataFixture = () => ({
  chart: {
    title: 'Campus Shuttle Use',
    unit: 'Trips',
    rows: [
      { label: 'Elm Stop', value: 24 },
      { label: 'Birch Stop', value: 12 },
      { label: 'Ash Stop', value: 0 },
    ],
  },
  mismatchNotice: {
    title: 'Lantern Workshop',
    items: [
      { label: 'Location', value: 'Maple Hall' },
      { label: 'Check-in', value: 'Before 9 a.m.' },
    ],
  },
  matchNotice: {
    title: 'Stargazing Night',
    items: [
      { label: 'Equipment', value: 'Bring a flashlight.' },
      { label: 'Meeting point', value: 'Hilltop Gate' },
    ],
  },
});

function visualExam(data = dataFixture()) {
  const exam = examFixture();
  const common = { points: 2, passageId: 'p1', reviewed: true };
  return {
    ...exam,
    passages: [{ id: 'p1', segments: [{ text: 'PRIVATE_GENERATION_CONTEXT' }] }],
    questions: [
      {
        ...common,
        id: 'chart',
        typeId: 'chart',
        number: 25,
        stem: '다음 도표의 내용과 일치하지 않는 것은?',
        data: { chart: data.chart },
        choices: [
          'Ash Stop recorded no trips.',
          'Elm Stop recorded twenty-four trips.',
          'Birch Stop had twice the trips of Elm Stop.',
          'More trips started at Birch Stop than at Ash Stop.',
          'Elm Stop had the most trips.',
        ],
        answer: 3,
        explanation: 'Elm had twice the trips of Birch.',
        evidence: [{ quote: 'Elm Stop: 24 Trips' }],
      },
      {
        ...common,
        id: 'notice-mismatch',
        typeId: 'notice_mismatch',
        number: 27,
        stem: '다음 안내문의 내용과 일치하지 않는 것은?',
        data: { notice: data.mismatchNotice },
        choices: [
          '오전 9시 이후에 도착한다.',
          '메이플 홀에서 열린다.',
          '랜턴을 만드는 프로그램이다.',
          '오전에 도착해야 한다.',
          '도착 시간을 안내한다.',
        ],
        answer: 1,
        explanation: '도착은 오전 9시 이전이다.',
        evidence: [{ quote: 'Check-in: Before 9 a.m.' }],
      },
      {
        ...common,
        id: 'notice-match',
        typeId: 'notice_match',
        number: 28,
        stem: '다음 안내문의 내용과 일치하는 것은?',
        data: { notice: data.matchNotice },
        choices: [
          '손전등을 현장에서 받는다.',
          '모임 장소는 실내이다.',
          '아침에 별을 관찰한다.',
          '언덕의 입구에 모인다.',
          '장비가 필요 없다.',
        ],
        answer: 4,
        explanation: '언덕 입구에 모인다.',
        evidence: [{ quote: 'Meeting point: Hilltop Gate' }],
      },
    ],
  };
}

const plainText = (pdf: TextPdfDocument) =>
  pdf.pages.flatMap((page) => page.runs.map((run) => run.text)).join(' ');

test('renders all three visual types in the question PDFs and keeps answer content teacher-only', async () => {
  const exam = visualExam();
  const canonical = examV2Schema.parse(exam);
  const document = prepareRenderDocument(
    canonical,
    'student',
    defaultLayoutProfile(canonical.settings),
  );
  assert.deepEqual(
    document.blocks[0].paragraphs.map((paragraph) => paragraph.role),
    ['stem', 'chart', 'body'],
  );
  assert.match(
    document.blocks[0].paragraphs[2].runs[0].text,
    /① Ash Stop recorded no trips\. ② Elm Stop/,
  );
  for (const variant of ['student', 'teacher'] as const) {
    const pdf = await readTextPdf(await renderExamPdf(exam, variant));
    const text = plainText(pdf);
    assert.match(text, /Campus Shuttle Use.*Trips.*Elm Stop.*24.*Birch Stop.*12.*Ash Stop.*0/);
    assert.match(text, /Lantern Workshop.*Location.*Maple Hall.*Check-in.*Before 9 a\.m\./);
    assert.match(
      text,
      /Stargazing Night.*Equipment.*Bring a flashlight\..*Meeting point.*Hilltop Gate/,
    );
    assert.doesNotMatch(text, /PRIVATE_GENERATION_CONTEXT/);
    assert.ok(pdf.pages.every((page) => page.lines.every((line) => !/\[2$/.test(line.text))));
    for (const marker of '①②③④⑤') assert.equal(text.split(marker).length - 1, 3, marker);

    // The 24 and 12 trip bars share a scale within the same column.
    const chartPage = pdf.pages.find((page) => page.runs.some((run) => run.text === 'Elm Stop'));
    assert.ok(chartPage);
    assert.ok(
      chartPage.rectangles.some((large) =>
        chartPage.rectangles.some(
          (small) =>
            Math.abs(large.width - 2 * small.width) < 0.1 &&
            Math.abs(large.x - small.x) < 0.1 &&
            Math.abs(large.height - small.height) < 0.1 &&
            small.y > large.y,
        ),
      ),
      'proportional chart bars should survive PDF rendering as vectors',
    );
    const noticeBoxes = pdf.pages.flatMap((page) =>
      page.rectangles.filter((rect) => rect.width > 200 && rect.height > 25),
    );
    assert.ok(noticeBoxes.length >= 2, 'both notices should be boxed');

    if (variant === 'student') {
      assert.doesNotMatch(text, /정답:|해설:|근거:|Elm had twice the trips of Birch/);
    } else {
      assert.match(text, /정답: 3/);
      assert.match(text, /해설: Elm had twice the trips of Birch\./);
      assert.match(text, /근거: Elm Stop: 24 Trips/);
    }
  }

  const key = plainText(await readTextPdf(await renderExamPdf(exam, 'answer-key')));
  assert.match(key, /25\. 3.*27\. 1.*28\. 4/);
  assert.doesNotMatch(key, /Campus Shuttle Use|Lantern Workshop|Stargazing Night/);
});

test('wraps long visual text without printing a grouped generation passage', async () => {
  const data = dataFixture();
  data.chart.title = `Literal #text("Keep") & <tag> ${'W'.repeat(60)}TitleEnd`;
  data.chart.unit = 'W'.repeat(20);
  data.chart.rows = [
    { label: `${'W'.repeat(26)}LabelEnd`, value: 0 },
    { label: 'Empty Hub', value: 0 },
  ];
  data.mismatchNotice.items = [
    { label: 'Check-in', value: 'Before 9 a.m.' },
    { label: 'W'.repeat(32), value: `${'W'.repeat(170)}ValueEnd` },
  ];
  const exam = visualExam(data);
  exam.questions[0].evidence = [{ quote: 'Empty Hub' }];
  const groupedExam = {
    ...exam,
    groups: [
      {
        id: 'visual-group',
        passageId: 'p1',
        instruction: '세 문항을 읽고 답하세요.',
        questionIds: exam.questions.map((question) => question.id),
      },
    ],
  };
  const pdf = await readTextPdf(await renderExamPdf(groupedExam, 'student'));
  const text = plainText(pdf).replace(/\s/g, '');
  assert.ok(text.includes('세문항을읽고답하세요.'));
  assert.ok(!text.includes('PRIVATE_GENERATION_CONTEXT'));
  assert.ok(text.includes(data.chart.title.replace(/\s/g, '')));
  assert.ok(text.includes(data.chart.rows[0].label));
  assert.ok(text.includes(data.mismatchNotice.items[1].value));
  for (const page of pdf.pages) {
    assert.ok(Math.abs(page.width - 595.28) < 0.2);
    for (const run of page.runs.filter((item) => /W|TitleEnd|LabelEnd|ValueEnd/.test(item.text))) {
      assert.ok(run.x >= 42 && run.x + run.width <= page.width - 42, run.text);
      assert.ok(run.x + run.width <= page.width / 2 - 11 || run.x >= page.width / 2 + 11, run.text);
    }
  }
});

test('preserves compact chart values for very small and precise numbers', async () => {
  const data = dataFixture();
  data.chart.rows = [
    { label: 'Tiny Measurement', value: Number.MIN_VALUE },
    { label: 'Precise Measurement', value: 0.12345678901234567 },
  ];
  const exam = visualExam(data);
  exam.questions[0].evidence = [{ quote: 'Tiny Measurement' }];
  const pdf = await readTextPdf(await renderExamPdf(exam, 'student'));
  const text = plainText(pdf).replace(/\s/g, '');
  assert.match(text, /TinyMeasurement5e-324PreciseMeasurement0\.12345678901234566/);
});
