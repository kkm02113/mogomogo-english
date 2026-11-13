import test from 'node:test';
import assert from 'node:assert/strict';
import { DOMMatrix, ImageData, Path2D } from '@napi-rs/canvas';
import { renderExamPdf } from '../lib/render/server.ts';
import { readTextPdf } from '../lib/format-import/text-pdf.ts';
import { defaultLayoutProfile } from '../lib/render/defaults.ts';
import { examV2Schema } from '../lib/domain/exam-v2.ts';
import { examFixture } from './fixtures/exam-v2.ts';

Object.assign(globalThis, { DOMMatrix, ImageData, Path2D });

test('wide short free-response answers do not overlap key cells or page margins', async () => {
  const exam = examV2Schema.parse(examFixture(5));
  for (const question of exam.questions) {
    question.reviewed = true;
    Object.assign(question, {
      typeId: 'legacy',
      legacyType: 'writing',
      choices: [],
      answer: 'WWWWWWWWWWWW',
    });
  }
  const profile = defaultLayoutProfile(exam.settings);
  const document = await readTextPdf(await renderExamPdf(exam, 'answer-key', profile));
  const answers = document.pages.flatMap((page) => {
    const right = page.width - (profile.page.margin.right * 72) / 25.4;
    for (const run of page.runs)
      assert.ok(run.x + run.width <= right + 1, `right ${run.x + run.width}, limit ${right}`);
    return page.runs.filter((run) => run.text.includes('WWWWWWWWWWWW'));
  });
  assert.equal(answers.length, 5);
  for (let index = 1; index < answers.length; index++) {
    const a = answers[index - 1];
    const b = answers[index];
    assert.ok(a.y + a.height <= b.y || a.x + a.width <= b.x);
  }
});

test('header title and subtitle reserve their full font heights', async () => {
  const exam = examV2Schema.parse(examFixture());
  exam.questions[0].reviewed = true;
  for (const variant of ['student', 'answer-key', 'teacher'] as const) {
    const document = await readTextPdf(await renderExamPdf(exam, variant));
    const title = document.pages[0].runs.filter((run) => run.size === 20);
    const subtitle = document.pages[0].runs.filter((run) => run.text.includes('연습 학원'));
    assert.ok(title.length && subtitle.length);
    const titleBottom = Math.max(...title.map((run) => run.y + run.height));
    const subtitleTop = Math.min(...subtitle.map((run) => run.y));
    assert.ok(
      titleBottom <= subtitleTop,
      `${variant}: title ${titleBottom}, subtitle ${subtitleTop}`,
    );
  }
});

test('newlines in header values and templates remain on one fitted header line', async () => {
  const exam = examV2Schema.parse(examFixture());
  exam.questions[0].reviewed = true;
  exam.title = '제목\n'.repeat(25);
  const profile = defaultLayoutProfile(exam.settings);
  profile.header.lines[0].template = '{제목}\n끝';
  for (const variant of ['student', 'answer-key', 'teacher'] as const) {
    const document = await readTextPdf(await renderExamPdf(exam, variant, profile));
    const title = document.pages[0].runs.filter((run) => run.size === 20);
    assert.ok(title.every((run) => run.y >= 0));
    const text = title
      .map((run) => run.text)
      .join('')
      .replace(/\s/g, '');
    assert.equal(text, '제목'.repeat(25) + '끝');
    assert.equal(new Set(title.map((run) => run.y.toFixed(2))).size, 1);
  }
});
