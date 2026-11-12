import test from 'node:test';
import assert from 'node:assert/strict';
import { PDFDocument } from 'pdf-lib';
import { renderExamPdf } from '../lib/render/server.ts';
import { examFixture } from './fixtures/exam-v2.ts';
import { defaultLayoutProfile } from '../lib/render/defaults.ts';
import { examV2Schema } from '../lib/domain/exam-v2.ts';
import { readVectors } from '../lib/format-import/geometry.ts';
import type { TextItem, TextMarkedContent } from 'pdfjs-dist/types/src/display/api';

const isTextItem = (item: TextItem | TextMarkedContent): item is TextItem => 'str' in item;

const ready = () => {
  const exam = examFixture();
  exam.questions.forEach((q) => (q.reviewed = true));
  return exam;
};
test('requires review before generating and produces all three PDF variants', async () => {
  await assert.rejects(renderExamPdf(examFixture(), 'student'));
  for (const variant of ['student', 'answer-key', 'teacher'] as const) {
    const pdf = await PDFDocument.load(await renderExamPdf(ready(), variant));
    assert.ok(pdf.getPageCount() >= 1);
    assert.ok(Math.abs(pdf.getPage(0).getWidth() - 595.28) < 0.2);
  }
});

test('renders B4, literal code and circled glyphs without student answers or cross-request leakage', async () => {
  const a = ready();
  a.questions[0].stem = '#read("/secret") ABC_UNIQUE';
  a.questions[0].explanation = 'HIDDEN_EXPLANATION';
  const b = ready();
  b.questions[0].stem = 'XYZ_UNIQUE';
  b.settings.paper = 'B4';
  const [aBytes, bBytes] = await Promise.all([
    renderExamPdf(a, 'student'),
    renderExamPdf(b, 'student'),
  ]);
  const pdf = await PDFDocument.load(bBytes);
  assert.ok(Math.abs(pdf.getPage(0).getWidth() - (257 * 72) / 25.4) < 0.2);
  const { DOMMatrix, ImageData, Path2D } = await import('@napi-rs/canvas');
  Object.assign(globalThis, { DOMMatrix, ImageData, Path2D });
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  async function extract(bytes: Uint8Array) {
    const doc = await pdfjs.getDocument({ data: bytes }).promise;
    let result = '';
    for (let page = 1; page <= doc.numPages; page++) {
      const content = await (await doc.getPage(page)).getTextContent();
      result += content.items.map((item) => ('str' in item ? item.str : '')).join(' ');
    }
    await doc.cleanup();
    return result;
  }
  const [aText, bText] = await Promise.all([extract(aBytes), extract(bBytes)]);
  assert.match(aText, /ABC_UNIQUE/);
  assert.match(aText, /#read/);
  assert.match(aText, /①/);
  assert.doesNotMatch(aText, /HIDDEN_EXPLANATION|XYZ_UNIQUE/);
  assert.match(bText, /XYZ_UNIQUE/);
  assert.doesNotMatch(bText, /ABC_UNIQUE/);
});

test('aborted request releases capacity for a subsequent render', async () => {
  const controller = new AbortController();
  const pending = renderExamPdf(ready(), 'student', undefined, controller.signal);
  controller.abort();
  await assert.rejects(pending);
  assert.ok((await renderExamPdf(ready(), 'student')).length > 1000);
});

test('sixty short answers fit on one page', async () => {
  const exam = examFixture(60);
  exam.questions.forEach((q) => (q.reviewed = true));
  const pdf = await PDFDocument.load(await renderExamPdf(exam, 'answer-key'));
  assert.equal(pdf.getPageCount(), 1);
});

test('long header and unbroken URL stay within the page margins', async () => {
  const exam = ready();
  exam.title = '긴제목'.repeat(30);
  exam.questions[0].segments = [{ text: `https://example.test/${'x'.repeat(500)}` }];
  const bytes = await renderExamPdf(exam, 'student');
  const { DOMMatrix, ImageData, Path2D } = await import('@napi-rs/canvas');
  Object.assign(globalThis, { DOMMatrix, ImageData, Path2D });
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const doc = await pdfjs.getDocument({ data: bytes }).promise;
  for (let n = 1; n <= doc.numPages; n++) {
    const page = await doc.getPage(n);
    const content = await page.getTextContent();
    for (const item of content.items) {
      if (!('str' in item) || !item.str.trim()) continue;
      assert.ok(item.transform[4] >= 41, `left edge ${item.transform[4]}`);
      assert.ok(
        item.transform[4] + item.width <= page.view[2] - 41,
        `right edge ${item.transform[4] + item.width}`,
      );
    }
  }
  await doc.cleanup();
});

test('a third concurrent render fails immediately and capacity is restored', async () => {
  const first = renderExamPdf(ready(), 'student');
  const second = renderExamPdf(ready(), 'teacher');
  await assert.rejects(renderExamPdf(ready(), 'answer-key'), /RENDER_BUSY/);
  await Promise.all([first, second]);
  assert.ok((await renderExamPdf(ready(), 'answer-key')).length > 1000);
});

test('oversized questions continue with a notice and retain their last text', async () => {
  const exam = ready();
  exam.questions[0].segments = [{ text: `${'Teams share ideas. '.repeat(500)}ENDMARKER` }];
  const bytes = await renderExamPdf(exam, 'student');
  const { DOMMatrix, ImageData, Path2D } = await import('@napi-rs/canvas');
  Object.assign(globalThis, { DOMMatrix, ImageData, Path2D });
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const doc = await pdfjs.getDocument({ data: bytes }).promise;
  assert.ok(doc.numPages > 1);
  const pages: string[] = [];
  for (let n = 1; n <= doc.numPages; n++) {
    const content = await (await doc.getPage(n)).getTextContent();
    pages.push(content.items.map((item) => ('str' in item ? item.str : '')).join(' '));
  }
  assert.match(pages[0], /다음 쪽에 계속/);
  assert.match(pages.join(' '), /ENDMARKER/);
  await doc.cleanup();
});

test('body indentation affects the first line only', async () => {
  const exam = ready();
  exam.questions[0].segments = [{ text: 'IndentProbe '.repeat(35) }];
  const bytes = await renderExamPdf(exam, 'student');
  const { DOMMatrix, ImageData, Path2D } = await import('@napi-rs/canvas');
  Object.assign(globalThis, { DOMMatrix, ImageData, Path2D });
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const doc = await pdfjs.getDocument({ data: bytes }).promise;
  const content = await (await doc.getPage(1)).getTextContent();
  const lines = content.items.filter(isTextItem).filter((item) => item.str.includes('IndentProbe'));
  assert.ok(lines.length >= 2);
  assert.ok(
    lines[0].transform[4] > lines[1].transform[4] + 5,
    `${lines[0].transform[4]} vs ${lines[1].transform[4]}`,
  );
  await doc.cleanup();
});

test('long free-response answers continue without losing their ending', async () => {
  const exam = ready();
  const question = {
    ...exam.questions[0],
    typeId: 'legacy',
    legacyType: 'writing',
    choices: [],
    answer: `${'free answer '.repeat(1000)}ENDANSWER`,
  };
  const input = { ...exam, questions: [question] };
  const bytes = await renderExamPdf(input, 'answer-key');
  const { DOMMatrix, ImageData, Path2D } = await import('@napi-rs/canvas');
  Object.assign(globalThis, { DOMMatrix, ImageData, Path2D });
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const doc = await pdfjs.getDocument({ data: bytes }).promise;
  assert.ok(doc.numPages > 1);
  let result = '';
  for (let n = 1; n <= doc.numPages; n++) {
    const content = await (await doc.getPage(n)).getTextContent();
    result += content.items.map((item) => ('str' in item ? item.str : '')).join(' ');
  }
  assert.match(result, /ENDANSWER/);
  await doc.cleanup();
});

test('short Korean choices share a row under the character limit', async () => {
  const exam = ready();
  exam.questions[0].choices = ['가나다라', '마바사아', '자차카타', '파하나라', '다라마바'];
  const bytes = await renderExamPdf(exam, 'student');
  const { DOMMatrix, ImageData, Path2D } = await import('@napi-rs/canvas');
  Object.assign(globalThis, { DOMMatrix, ImageData, Path2D });
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const doc = await pdfjs.getDocument({ data: bytes }).promise;
  const content = await (await doc.getPage(1)).getTextContent();
  const choices = content.items
    .filter(isTextItem)
    .filter((item) => /가나다라|마바사아/.test(item.str));
  assert.ok(choices.length > 0);
  if (choices.length > 1) assert.equal(choices[0].transform[5], choices[1].transform[5]);
  else assert.match(choices[0].str, /가나다라.*마바사아/);
  await doc.cleanup();
});

test('only two-column question layouts have a central divider', async () => {
  const { DOMMatrix, ImageData, Path2D } = await import('@napi-rs/canvas');
  Object.assign(globalThis, { DOMMatrix, ImageData, Path2D });
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  async function centralDivider(variant: 'student' | 'answer-key') {
    const doc = await pdfjs.getDocument({ data: await renderExamPdf(ready(), variant) }).promise;
    const page = await doc.getPage(1);
    const vectors = readVectors(await page.getOperatorList(), pdfjs.OPS, [1, 0, 0, 1, 0, 0]);
    const middle = page.view[2] / 2;
    const found = vectors.segments.some(
      (line) =>
        Math.abs(line.x1 - middle) < 1 &&
        Math.abs(line.x2 - middle) < 1 &&
        Math.abs(line.y2 - line.y1) > 500,
    );
    await doc.cleanup();
    return found;
  }
  assert.equal(await centralDivider('student'), true);
  assert.equal(await centralDivider('answer-key'), false);
});

test('dash page numbers use ASCII hyphens', async () => {
  const exam = ready();
  const profile = defaultLayoutProfile(examV2Schema.parse(exam).settings);
  profile.footer.pageNumber = '- n -';
  const { DOMMatrix, ImageData, Path2D } = await import('@napi-rs/canvas');
  Object.assign(globalThis, { DOMMatrix, ImageData, Path2D });
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const doc = await pdfjs.getDocument({ data: await renderExamPdf(exam, 'student', profile) })
    .promise;
  const content = await (await doc.getPage(1)).getTextContent();
  const footer = content.items
    .filter(isTextItem)
    .filter((item) => item.transform[5] < 40)
    .map((item) => item.str)
    .join(' ');
  assert.match(footer, /-\s*1\s*-/);
  await doc.cleanup();
});
