import test from 'node:test';
import assert from 'node:assert/strict';
import { DOMMatrix, ImageData, Path2D } from '@napi-rs/canvas';
import { renderExamPdf } from '../lib/render/server.ts';
import { readTextPdf } from '../lib/format-import/text-pdf.ts';
import { defaultLayoutProfile } from '../lib/render/defaults.ts';
import { examV2Schema } from '../lib/domain/exam-v2.ts';
import { examFixture } from './fixtures/exam-v2.ts';
import { syntheticPassage } from './fixtures/render-exams.ts';

Object.assign(globalThis, { DOMMatrix, ImageData, Path2D });

function groupedExam(preceding = 2, sentences = 20) {
  const exam = examV2Schema.parse(examFixture(preceding + 2));
  exam.questions.forEach((question, index) => {
    question.reviewed = true;
    question.stem = index < preceding ? '앞 문항' : 'GROUPMEMBER' + (index - preceding);
    if (index < preceding) question.segments = [{ text: syntheticPassage(8) }];
    else {
      question.passageId = 'grouped';
      delete question.segments;
    }
  });
  exam.questions.at(-1)!.choices[4] = 'GROUPFINALCHOICE';
  exam.passages.push({
    id: 'grouped',
    segments: [{ text: 'GROUPSTART ' + syntheticPassage(sentences) + ' GROUPEND' }],
  });
  exam.groups = [
    {
      id: 'group',
      passageId: 'grouped',
      instruction: 'GROUPHEADER 두 문항을 함께 읽으세요.',
      questionIds: exam.questions.slice(preceding).map((question) => question.id),
    },
  ];
  return exam;
}

function locations(document: Awaited<ReturnType<typeof readTextPdf>>) {
  return [
    'GROUPHEADER',
    'GROUPSTART',
    'GROUPEND',
    'GROUPMEMBER0',
    'GROUPMEMBER1',
    'GROUPFINALCHOICE',
  ].map((marker) => {
    const page = document.pages.find((page) => page.runs.some((run) => run.text.includes(marker)));
    assert.ok(page, marker);
    return page.number;
  });
}

test('a two-column group moves off a partially used page and keeps its final choice', async () => {
  const exam = groupedExam();
  const profile = defaultLayoutProfile(exam.settings);
  const document = await readTextPdf(await renderExamPdf(exam, 'student', profile));
  const pages = locations(document);
  assert.equal(new Set(pages).size, 1, 'group pages: ' + pages);
  assert.equal(pages[0], 2);
});

test('a two-column group at the start uses the first page without a blank page', async () => {
  const exam = groupedExam(0);
  const document = await readTextPdf(await renderExamPdf(exam, 'student'));
  assert.deepEqual(locations(document), [1, 1, 1, 1, 1, 1]);
  assert.equal(document.pages.length, 1);
});

test('disabling group keep permits a group to flow from a partially used page', async () => {
  const exam = groupedExam();
  const profile = defaultLayoutProfile(exam.settings);
  profile.question.keepGroupOnPage = false;
  const document = await readTextPdf(await renderExamPdf(exam, 'student', profile));
  const pages = locations(document);
  assert.equal(pages[0], 1);
  assert.ok(new Set(pages).size > 1);
});

test('a group exceeding a whole page continues and preserves its final choice', async () => {
  const exam = groupedExam(0, 80);
  const document = await readTextPdf(await renderExamPdf(exam, 'student'));
  assert.ok(new Set(locations(document)).size > 1);
  const text = document.pages.flatMap((page) => page.runs.map((run) => run.text)).join('');
  assert.ok(text.includes('다음 쪽에 계속'));
  for (const page of document.pages)
    for (const run of page.runs) assert.ok(run.y >= -1 && run.y + run.height <= page.height + 1);
});
