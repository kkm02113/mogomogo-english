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

test('oversized worksheet keeps all Korean and URL text inside page margins', async () => {
  const { representativeRenderExams } = await import('./fixtures/render-exams.ts');
  const { readTextPdf } = await import('../lib/format-import/text-pdf.ts');
  const { DOMMatrix, ImageData, Path2D } = await import('@napi-rs/canvas');
  Object.assign(globalThis, { DOMMatrix, ImageData, Path2D });
  const exam = representativeRenderExams().worksheet;
  const profile = defaultLayoutProfile(exam.settings, 'worksheet');
  const document = await readTextPdf(await renderExamPdf(exam, 'student', profile));
  for (const page of document.pages) {
    const right = page.width - (profile.page.margin.right * 72) / 25.4;
    for (const run of page.runs)
      assert.ok(
        run.x + run.width <= right + 1,
        `page ${page.number}, right edge ${run.x + run.width}, limit ${right + 1}`,
      );
  }
  const text = document.pages
    .flatMap((page) => page.runs.map((run) => run.text))
    .join('')
    .replace(/[\s\u200b]/g, '');
  assert.ok(text.includes(`https://example.test/${'longpath'.repeat(60)}`));
  assert.ok(text.includes('한글줄바꿈검사'.repeat(30)));
});

test('ordinary questions keep their passage in the same column', async () => {
  const exam = examV2Schema.parse(examFixture(3));
  for (const [index, question] of exam.questions.entries()) {
    question.reviewed = true;
    question.segments = [{ text: `Start${index} ${syntheticPassage(8)} End${index}` }];
  }
  const document = await readTextPdf(await renderExamPdf(exam, 'student'));
  function location(marker: string) {
    for (const page of document.pages) {
      const run = page.runs.find((item) => item.text.includes(marker));
      if (run) return [page.number, Number(run.x >= page.width / 2)];
    }
    assert.fail(`Missing ${marker}`);
  }
  for (let index = 0; index < 3; index++)
    assert.deepEqual(location(`Start${index}`), location(`End${index}`));
  const text = document.pages.flatMap((page) => page.runs.map((run) => run.text)).join('');
  assert.ok(!text.includes('다음 쪽에 계속'));
});

test('custom short pages measure blocks at their actual column width', async () => {
  const exam = examV2Schema.parse(examFixture());
  exam.questions[0].reviewed = true;
  exam.questions[0].segments = [{ text: `${syntheticPassage(18)} ENDSHORTPAGE` }];
  const profile = defaultLayoutProfile(exam.settings);
  profile.page.heightMm = 148;
  const document = await readTextPdf(await renderExamPdf(exam, 'student', profile));
  assert.ok(document.pages.length > 1);
  const text = document.pages.flatMap((page) => page.runs.map((run) => run.text)).join(' ');
  assert.ok(text.includes('ENDSHORTPAGE'));
  for (const page of document.pages)
    for (const run of page.runs)
      assert.ok(run.y >= -1 && run.y + run.height <= page.height + 1, `page ${page.number}`);
});

test('multi-page student headers retain their title with reserved top space', async () => {
  const { representativeRenderExams } = await import('./fixtures/render-exams.ts');
  const exam = representativeRenderExams().worksheet;
  const document = await readTextPdf(await renderExamPdf(exam, 'student'));
  for (const page of document.pages) {
    const title = page.runs.filter((run) => run.size === 20);
    assert.ok(
      title
        .map((run) => run.text)
        .join('')
        .replace(/\s/g, '')
        .includes(exam.title.replace(/\s/g, '')),
    );
    assert.ok(Math.min(...title.map((run) => run.y)) >= (4 * 72) / 25.4);
  }
});

test('left page numbers do not overlap continuation labels', async () => {
  const exam = examV2Schema.parse(examFixture());
  exam.questions[0].reviewed = true;
  exam.questions[0].segments = [{ text: syntheticPassage(50) }];
  const profile = defaultLayoutProfile(exam.settings);
  profile.footer.align = 'left';
  const document = await readTextPdf(await renderExamPdf(exam, 'student', profile));
  const notice = document.pages[0].runs.find((run) => run.text.includes('다음 쪽에 계속'));
  assert.ok(notice);
  assert.ok(notice.x > document.pages[0].width / 2);
});

test('answer-key column count comes from the profile', async () => {
  const exam = examV2Schema.parse(examFixture(9));
  exam.questions.forEach((question) => {
    question.reviewed = true;
  });
  const profile = defaultLayoutProfile(exam.settings);
  Object.assign(profile.metrics, { answerKeyColumns: 3 });
  const document = await readTextPdf(await renderExamPdf(exam, 'answer-key', profile));
  const positions = document.pages[0].runs
    .filter((run) => /^\d+\./.test(run.text))
    .map((run) => Math.round(run.x));
  assert.equal(new Set(positions).size, 3);
});

test('header rules remain below the header glyphs in every output', async () => {
  const exam = examV2Schema.parse(examFixture());
  exam.questions[0].reviewed = true;
  for (const variant of ['student', 'answer-key', 'teacher'] as const) {
    const profile = defaultLayoutProfile(exam.settings);
    const document = await readTextPdf(await renderExamPdf(exam, variant, profile));
    const page = document.pages[0];
    const headerBottom = Math.max(
      ...page.runs
        .filter((run) => run.y < (profile.page.margin.top * 72) / 25.4)
        .map((run) => run.y + run.height),
    );
    const rule = page.segments.find(
      (line) =>
        Math.abs(line.y1 - line.y2) < 0.1 &&
        Math.abs(line.x2 - line.x1) > 400 &&
        line.y1 < (profile.page.margin.top * 72) / 25.4,
    );
    assert.ok(rule);
    assert.ok(rule.y1 >= headerBottom, `${variant}: line ${rule.y1}, glyph bottom ${headerBottom}`);
  }
});

test('a group that fits across two columns stays on one page', async () => {
  const exam = examV2Schema.parse(examFixture(3));
  exam.questions.forEach((question) => {
    question.reviewed = true;
  });
  exam.questions[0].segments = [{ text: syntheticPassage(12) }];
  const members = exam.questions.slice(1);
  exam.passages.push({
    id: 'shared-long',
    segments: [{ text: `GROUPSTART ${syntheticPassage(20)} GROUPEND` }],
  });
  for (const [index, question] of members.entries()) {
    question.passageId = 'shared-long';
    question.stem = `GROUPMEMBER${index}`;
    delete question.segments;
  }
  exam.groups = [
    {
      id: 'group-long',
      passageId: 'shared-long',
      instruction: '두 문항을 함께 읽으세요.',
      questionIds: members.map((q) => q.id),
    },
  ];
  const document = await readTextPdf(await renderExamPdf(exam, 'student'));
  const pages = ['GROUPSTART', 'GROUPEND', 'GROUPMEMBER0', 'GROUPMEMBER1'].map((marker) => {
    const page = document.pages.find((page) => page.runs.some((run) => run.text.includes(marker)));
    assert.ok(page, marker);
    return page.number;
  });
  assert.equal(new Set(pages).size, 1);
  for (const page of document.pages)
    for (const run of page.runs) assert.ok(run.y >= -1 && run.y + run.height <= page.height + 1);
});
