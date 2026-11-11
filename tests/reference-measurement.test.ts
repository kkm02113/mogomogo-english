import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PDFDocument,
  StandardFonts,
  degrees,
  pushGraphicsState,
  rectangle,
  clip,
  endPath,
  popGraphicsState,
} from 'pdf-lib';
import { measureTextPdf } from '../lib/format-import/measure-text-pdf.ts';
import {
  groupTextRuns,
  readTextPdf,
  type TextPdfDocument,
  type PdfLine,
} from '../lib/format-import/text-pdf.ts';
import { readReadingItems } from '../lib/calibration/reading-items.ts';
import { parseAnswerKey } from '../lib/calibration/answer-key.ts';
import { layoutMeasurementSchema } from '../lib/calibration/schema.ts';
import { fontExtents, fontFamilyCode } from '../lib/format-import/geometry.ts';

test('fonts with non-finite height metadata use an explicit bounded fallback', () => {
  assert.deepEqual(fontExtents(NaN, -Infinity), { ascent: 0.8, descent: -0.2, fallback: true });
  assert.deepEqual(fontExtents(0.7, -0.25), { ascent: 0.7, descent: -0.25, fallback: false });
});

test('original font metadata takes priority over generic fallback family names', () => {
  assert.equal(fontFamilyCode('DemoSerif', 'sans-serif'), 1);
  assert.equal(fontFamilyCode('DemoSans', 'serif'), 2);
  assert.equal(fontFamilyCode('Embedded123', 'sans-serif'), 0);
});

async function syntheticPdf(rotation = 0) {
  const pdf = await PDFDocument.create();
  const page = pdf.addPage([600, 800]);
  if (rotation) page.setRotation(degrees(rotation));
  const font = await pdf.embedFont(StandardFonts.TimesRoman);
  page.drawText('18. Select a description.', { x: 40, y: 680, size: 14, font });
  page.drawText('SYNTHETIC_PRIVATE_SENTINEL birds learn.', { x: 40, y: 650, size: 12, font });
  page.drawText('They compare quiet gardens.', { x: 40, y: 632, size: 12, font });
  page.drawText('19. Select a description.', { x: 330, y: 680, size: 14, font });
  page.drawText('Small teams share ideas.', { x: 330, y: 650, size: 12, font });
  page.drawText('They build useful tools.', { x: 330, y: 632, size: 12, font });
  page.drawLine({ start: { x: 300, y: 100 }, end: { x: 300, y: 700 }, thickness: 0.5 });
  page.drawRectangle({ x: 330, y: 500, width: 180, height: 50, borderWidth: 0.75 });
  return pdf.save();
}

test('PDF measurement preserves page geometry, text size, two columns and vector rules', async () => {
  const bytes = await syntheticPdf();
  const original = Uint8Array.from(bytes);
  const value = await measureTextPdf(bytes);
  assert.equal(value.pages, 1);
  assert.equal(value.textPages, 1);
  assert.equal(value.values.pageWidthMm, 211.667);
  assert.equal(value.values.pageHeightMm, 282.222);
  assert.equal(value.values.columnCount, 2);
  assert.equal(value.values.dividerWidthPt, 0.5);
  assert.equal(value.values.bodySizePt, 12);
  assert.equal(value.values.bodyLeadingPt, 18);
  assert.equal(value.values.bodyFamilyCode, 1);
  assert.equal(value.values.boxCount, 1);
  assert.equal(value.values.numberSizePt, 14);
  assert.ok(value.values.marginLeftMm! > 14 && value.values.marginLeftMm! < 14.2);
  assert.deepEqual(bytes, original);
  assert.equal(JSON.stringify(value).includes('SYNTHETIC_PRIVATE_SENTINEL'), false);
  assert.equal(
    layoutMeasurementSchema.safeParse({ ...value, rawText: 'FORBIDDEN' }).success,
    false,
  );
});

test('rotated and empty PDFs are explicit instead of fabricated layout measurements', async () => {
  const rotated = await measureTextPdf(await syntheticPdf(90));
  assert.equal(rotated.values.pageWidthMm, 282.222);
  assert.equal(rotated.values.pageHeightMm, 211.667);
  assert.equal(rotated.values.columnCount, null);
  assert.ok(rotated.unmeasured.includes('ROTATED_TEXT_LAYOUT'));
  const pdf = await PDFDocument.create();
  pdf.addPage([600, 800]);
  const empty = await measureTextPdf(await pdf.save());
  assert.equal(empty.textPages, 0);
  assert.equal(empty.values.bodySizePt, null);
  assert.equal(empty.values.marginLeftMm, null);
  assert.ok(empty.unmeasured.includes('NO_TEXT_LAYER'));
});

test('the PDF reader orders columns independently and never detaches the input bytes', async () => {
  const bytes = await syntheticPdf();
  const length = bytes.byteLength;
  const value = await readTextPdf(bytes);
  assert.equal(bytes.byteLength, length);
  assert.deepEqual(
    value.pages[0].lines
      .filter((line) => /^1[89]\./.test(line.text))
      .map((line) => line.text.slice(0, 2)),
    ['18', '19'],
  );
});

function documentWithLines(entries: [string, number, number][]): TextPdfDocument {
  const lines: PdfLine[] = entries.map(([text, x, y]) => ({
    text,
    x,
    y,
    baseline: y + 12,
    width: 200,
    height: 12,
    size: 12,
    familyCode: 1,
    boldCode: 0,
    column: x < 300 ? 0 : 1,
    runs: [],
  }));
  return {
    pages: [
      {
        number: 1,
        width: 600,
        height: 800,
        rotation: 0,
        lines,
        runs: [],
        segments: [],
        rectangles: [],
      },
    ],
  };
}

test('reading measurement separates stems, choices, footnotes and neighboring columns', () => {
  const document = documentWithLines([
    ['18. 질문을 고르시오.', 40, 120],
    ['Small teams share ideas.', 40, 150],
    ['* share: 뜻', 40, 180],
    ['① first choice ② second choice', 40, 200],
    ['③ third choice ④ fourth choice ⑤ fifth choice', 40, 220],
    ['19. 질문을 고르시오.', 330, 120],
    ['We listen because people explain.', 330, 150],
    ['① calm → happy', 330, 180],
    ['② sad → angry', 330, 200],
    ['③ happy → calm', 330, 220],
    ['④ sad → calm', 330, 240],
    ['⑤ angry → calm', 330, 260],
  ]);
  const items = readReadingItems(
    document,
    new Map([
      [18, 2],
      [19, 1],
    ]),
  );
  assert.equal(items.length, 2);
  assert.equal(items[0].passage, 'Small teams share ideas.');
  assert.equal(items[0].glossCount, 1);
  assert.deepEqual(items[0].choices, [
    'first choice',
    'second choice',
    'third choice',
    'fourth choice',
    'fifth choice',
  ]);
  assert.equal(items[0].answer, 2);
  assert.equal(items[1].typeId, 'mood_change');
  assert.equal(items[1].passage, 'We listen because people explain.');
});

test('long-question groups share the passage and inline choices are not fabricated', () => {
  const document = documentWithLines([
    ['[41~42] 묶음 안내', 40, 120],
    ['A small team builds a quiet garden.', 40, 150],
    ['41. 제목을 고르시오.', 40, 300],
    ['① one ② two ③ three ④ four ⑤ five', 40, 330],
    ['42. (a)~(e) 낱말을 고르시오.', 40, 360],
    ['[43~45] 묶음 안내', 330, 120],
    ['(A) Another team explains its plans.', 330, 150],
    ['43. 순서를 고르시오.', 330, 300],
    ['① (B)-(C)-(D) ② (C)-(B)-(D)', 330, 330],
    ['③ (C)-(D)-(B) ④ (D)-(B)-(C) ⑤ (D)-(C)-(B)', 330, 350],
    ['44. 대상을 고르시오.', 330, 380],
    ['45. 내용을 고르시오.', 330, 420],
    ['① 가 ② 나 ③ 다 ④ 라 ⑤ 마', 330, 450],
  ]);
  const items = readReadingItems(document, new Map());
  assert.equal(items.length, 5);
  assert.equal(items[0].passage, 'A small team builds a quiet garden.');
  assert.equal(items[1].passage, items[0].passage);
  assert.equal(items[1].sharedPassageKey, items[0].sharedPassageKey);
  assert.deepEqual(items[1].choices, []);
  assert.equal(items[2].passage, 'Another team explains its plans.');
  assert.equal(items[4].passage, items[2].passage);
});

test('answer-key tables require unambiguous numbered answers', () => {
  const table = documentWithLines([
    ['1 ③ 2 ⑤ 3 ① 4 ④ 5 ②', 40, 80],
    ['18. 문항 해설', 40, 200],
    ['① wrong ② wrong', 40, 230],
  ]);
  assert.deepEqual(
    [...parseAnswerKey(table)],
    [
      [1, 3],
      [2, 5],
      [3, 1],
      [4, 4],
      [5, 2],
    ],
  );
  assert.equal(parseAnswerKey(documentWithLines([['1 ③ 1 ④', 40, 80]])).has(1), false);
});

test('clipping paths are not counted as visible question boxes', async () => {
  const pdf = await PDFDocument.create();
  const page = pdf.addPage([600, 800]);
  page.pushOperators(
    pushGraphicsState(),
    rectangle(10, 10, 400, 500),
    clip(),
    endPath(),
    popGraphicsState(),
  );
  assert.equal((await readTextPdf(await pdf.save())).pages[0].rectangles.length, 0);
});

test('different font baselines on one physical line are joined without joining neighboring rows', () => {
  const base = { y: 100, height: 14, size: 14, familyCode: 1, boldCode: 0 };
  const lines = groupTextRuns(
    [
      { ...base, text: '①', x: 40, width: 12, baseline: 112 },
      { ...base, text: 'one choice', x: 56, width: 60, baseline: 115, size: 11.5 },
      { ...base, text: '②', x: 40, width: 12, baseline: 130 },
      { ...base, text: 'next choice', x: 56, width: 65, baseline: 133, size: 11.5 },
    ],
    600,
  );
  assert.deepEqual(
    lines.map((line) => line.text),
    ['① one choice', '② next choice'],
  );
});

test('wrapped summary instructions do not consume the original passage', () => {
  const document = documentWithLines([
    ['40. 글을 읽으시오.', 40, 120],
    ['빈칸 (A), (B)를 고르시오.', 40, 140],
    ['Small teams share useful ideas.', 40, 170],
    ['(A) teams build (B) tools.', 40, 220],
    ['① one ② two ③ three ④ four ⑤ five', 40, 260],
  ]);
  assert.equal(readReadingItems(document, new Map())[0].passage, 'Small teams share useful ideas.');
});

test('answer tables can extend below a neighboring column first explanation', () => {
  const document = documentWithLines([
    ['4. 다른 단의 해설', 330, 200],
    ['1 ③ 2 ⑤ 3 ① 4 ④ 5 ②', 40, 300],
    ['1. 첫 해설', 40, 500],
  ]);
  assert.equal(parseAnswerKey(document).size, 5);
});

test('choices close to the bottom margin are retained while numeric page footers are omitted', () => {
  const document = documentWithLines([
    ['18. 질문을 고르시오.', 40, 120],
    ['Small teams share ideas.', 40, 150],
    ['① first', 40, 680],
    ['② second', 40, 698],
    ['③ third', 40, 716],
    ['④ fourth', 40, 734],
    ['⑤ fifth', 40, 750],
    ['1 / 1', 40, 780],
  ]);
  assert.deepEqual(readReadingItems(document, new Map())[0].choices, [
    'first',
    'second',
    'third',
    'fourth',
    'fifth',
  ]);
});

test('answer grids do not depend on artificial spaces between numbered cells', () => {
  assert.deepEqual(
    [...parseAnswerKey(documentWithLines([['1③2⑤3①4④5②', 40, 120]]))],
    [
      [1, 3],
      [2, 5],
      [3, 1],
      [4, 4],
      [5, 2],
    ],
  );
});

test('a dense answer row survives neighboring-column prose without treating prose as a table', () => {
  const document = documentWithLines([
    ['1③2⑤3①4④5② Neighboring transcript continues here.', 40, 120],
    ['6① isolated example with words 7②', 40, 150],
    ['1. First explanation.', 40, 400],
  ]);
  assert.equal(parseAnswerKey(document).size, 5);
});
