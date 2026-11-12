import test from 'node:test';
import assert from 'node:assert/strict';
import { PDFDocument, StandardFonts, degrees } from 'pdf-lib';
import { readReadingItems } from '../lib/calibration/reading-items.ts';
import { readTextPdf, type PdfLine, type TextPdfDocument } from '../lib/format-import/text-pdf.ts';
import { measureDocumentLayout } from '../lib/format-import/measure-text-pdf.ts';
import { measureDifficulty } from '../lib/difficulty/metrics.ts';

test('gloss counts include multiple entries, multiword terms and entries after choices', () => {
  const texts = [
    '18. 질문을 고르시오.',
    'Small teams share ideas.',
    '* seed bank: 뜻 ** common ground: 뜻',
    '① first ② second ③ third ④ fourth ⑤ fifth',
    '*** co-author: 뜻',
  ];
  const lines: PdfLine[] = texts.map((text, index) => ({
    text,
    x: 40,
    y: 120 + index * 20,
    baseline: 132 + index * 20,
    width: 200,
    height: 12,
    size: 12,
    familyCode: 1,
    boldCode: 0,
    column: 0,
    runs: [],
  }));
  const document: TextPdfDocument = {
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
  const item = readReadingItems(document, new Map())[0];
  assert.equal(item.glossCount, 3);
  assert.equal(item.passage, 'Small teams share ideas.');
  assert.deepEqual(item.choices, ['first', 'second', 'third', 'fourth', 'fifth']);
});

test('rotated text on an unrotated page has transformed bounds and explicit missing role metrics', async () => {
  const pdf = await PDFDocument.create();
  const page = pdf.addPage([600, 800]);
  const font = await pdf.embedFont(StandardFonts.TimesRoman);
  page.drawText('Small teams share ideas.', {
    x: 100,
    y: 200,
    size: 12,
    font,
    rotate: degrees(90),
  });
  const document = await readTextPdf(await pdf.save());
  const run = document.pages[0].runs[0];
  assert.ok(run.height > run.width * 3);
  assert.ok(run.width < 15);
  assert.ok(Math.abs(run.width - 10.8) < 0.001);
  assert.ok(Math.abs(run.height - font.widthOfTextAtSize('Small teams share ideas.', 12)) < 0.001);
  assert.equal(document.pages[0].rotation, 0);
  const result = measureDocumentLayout(document);
  assert.equal(result.values.bodySizePt, null);
  assert.ok(result.unmeasured.includes('TRANSFORMED_TEXT_LAYOUT'));
  assert.deepEqual(readReadingItems(document, new Map()), []);
});

test('horizontal italic shear retains the horizontal baseline and font height', async () => {
  const pdf = await PDFDocument.create();
  const page = pdf.addPage([600, 800]);
  const font = await pdf.embedFont(StandardFonts.TimesRoman);
  page.drawText('Small teams share ideas.', { x: 40, y: 500, size: 12, font, ySkew: degrees(18) });
  const document = await readTextPdf(await pdf.save());
  assert.equal(document.pages[0].hasNonHorizontalText, false);
  assert.equal(measureDocumentLayout(document).values.bodySizePt, 12);
});

test('non-shared group headers end the previous choices without changing their metrics', () => {
  const texts = [
    '37. 순서를 고르시오.',
    '(A) Small teams share ideas.',
    '① (B)-(C)-(A)',
    '② (C)-(A)-(B)',
    '③ (C)-(B)-(A)',
    '④ (A)-(C)-(B)',
    '⑤ (B)-(A)-(C)',
    '[38~39] 다음 안내문은 선택지가 아닙니다.',
    '다음 문항의 지시가 이어집니다.',
    '38. 문장을 넣으시오.',
    'Another team builds tools.',
  ];
  const lines: PdfLine[] = texts.map((text, index) => ({
    text,
    x: 40,
    y: 120 + index * 20,
    baseline: 132 + index * 20,
    width: 200,
    height: 12,
    size: 12,
    familyCode: 1,
    boldCode: 0,
    column: 0,
    runs: [],
  }));
  const document: TextPdfDocument = {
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
  const items = readReadingItems(document, new Map([[37, 5]]));
  const metrics = measureDifficulty(items[0]);
  assert.equal(metrics.choiceLengthMean, 3);
  assert.equal(metrics.choiceLengthStdDev, 0);
  assert.equal(metrics.choiceLengthRange, 0);
  assert.equal(metrics.answerUniqueLongest, 0);
  assert.equal(
    items[0].choices.some((choice) => choice.includes('[38~39]')),
    false,
  );
  assert.equal(items[1].passage, 'Another team builds tools.');
});
