import test from 'node:test';
import assert from 'node:assert/strict';
import { zipSync, strToU8 } from 'fflate';
import { PDFDocument } from 'pdf-lib';
import { createCanvas } from '@napi-rs/canvas';
import { detectReferenceFormat, extractReference } from '../lib/references/extract.ts';
import { prepareApproval } from '../lib/references/workflow.ts';
import { transcribeImage } from '../lib/references/ocr.ts';

const docx = zipSync({
  '[Content_Types].xml': strToU8(
    '<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>',
  ),
  'word/document.xml': strToU8(
    '<?xml version="1.0"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>Learning grows when students explain their choices.</w:t></w:r></w:p></w:body></w:document>',
  ),
});
const hwpx = zipSync({
  mimetype: strToU8('application/hwp+zip'),
  'Contents/content.hpf': strToU8('<package/>'),
  'Contents/section0.xml': strToU8(
    '<hp:sec xmlns:hp="http://www.hancom.co.kr/hwpml/2011/paragraph"><hp:p><hp:run><hp:t>Students compare two ideas before choosing an answer.</hp:t></hp:run></hp:p></hp:sec>',
  ),
});

test('format detection checks bytes and inner ZIP members, not extension alone', () => {
  assert.equal(
    detectReferenceFormat(
      strToU8('A complete English passage about a class discussion.'),
      'unit.txt',
    ),
    'txt',
  );
  assert.equal(detectReferenceFormat(docx, 'unit.docx'), 'docx');
  assert.equal(detectReferenceFormat(hwpx, 'unit.hwpx'), 'hwpx');
  assert.throws(() => detectReferenceFormat(docx, 'unit.hwpx'));
  assert.throws(() => detectReferenceFormat(strToU8('not a pdf'), 'unit.pdf'));
});

test('photo signatures must match their extension', () => {
  const jpeg = Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 0, 1]);
  const png = Uint8Array.from([137, 80, 78, 71, 13, 10, 26, 10, 0]);
  const webp = strToU8('RIFF1234WEBP');
  assert.equal(detectReferenceFormat(jpeg, 'camera.jpg'), 'jpg');
  assert.equal(detectReferenceFormat(jpeg, 'camera.jpeg'), 'jpeg');
  assert.equal(detectReferenceFormat(png, 'scan.png'), 'png');
  assert.equal(detectReferenceFormat(webp, 'scan.webp'), 'webp');
  assert.throws(() => detectReferenceFormat(jpeg, 'camera.png'), /형식/);
  assert.throws(() => detectReferenceFormat(strToU8('not an image'), 'camera.jpg'), /형식/);
});

test('photo transcription sends image bytes to vision model and yields reviewable paragraphs', async () => {
  const jpeg = Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 0, 1]);
  const calls: unknown[] = [];
  const fetchImpl = async (_url: string | URL | Request, init?: RequestInit) => {
    calls.push(JSON.parse(String(init?.body)));
    return new Response(
      JSON.stringify({
        choices: [
          {
            message: {
              content: JSON.stringify({
                text: 'Learning improves when students explain their reasoning.\n\nThey compare evidence before choosing an answer.',
              }),
            },
            finish_reason: 'stop',
          },
        ],
      }),
      { status: 200 },
    );
  };
  const result = await extractReference(jpeg, 'jpg', (bytes) =>
    transcribeImage(bytes, 'image/jpeg', {
      key: 'test-key',
      model: 'google/gemini-3.1-flash-lite',
      fetchImpl,
    }),
  );
  assert.equal(result.paragraphs.length, 2);
  assert.match(result.paragraphs[0].text, /Learning improves/);
  const content = (
    calls[0] as { messages: { content: { type: string; image_url?: { url: string } }[] }[] }
  ).messages[0].content;
  assert.equal(content[1].image_url?.url, 'data:image/jpeg;base64,/9j/4AAB');
  assert.ok(result.warnings.some((warning) => warning.includes('OCR')));
});

test('photo transcription rejects empty or cut-off OCR results', async () => {
  const bytes = Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 0, 1]);
  for (const choice of [
    { message: { content: JSON.stringify({ text: '' }) }, finish_reason: 'stop' },
    { message: { content: 'partial' }, finish_reason: 'length' },
  ]) {
    await assert.rejects(
      transcribeImage(bytes, 'image/jpeg', {
        key: 'test-key',
        model: 'google/gemini-3.1-flash-lite',
        fetchImpl: async () => new Response(JSON.stringify({ choices: [choice] }), { status: 200 }),
      }),
      /OCR|텍스트/,
    );
  }
});

test('TXT, DOCX, and HWPX extraction preserve teacher-reviewable text', async () => {
  const txt = await extractReference(
    strToU8('First English paragraph about learning.\n\nSecond paragraph about feedback.'),
    'txt',
  );
  assert.equal(txt.paragraphs.length, 2);
  const doc = await extractReference(docx, 'docx');
  assert.match(doc.paragraphs[0].text, /students explain their choices/);
  const hwp = await extractReference(hwpx, 'hwpx');
  assert.match(hwp.paragraphs[0].text, /Students compare two ideas/);
});

test('text-layer PDF works; scanned PDF pages are rendered for OCR', async () => {
  const pdf = await PDFDocument.create();
  const page = pdf.addPage([500, 700]);
  page.drawText('Learning improves when students explain their reasoning.', { x: 40, y: 600 });
  const extracted = await extractReference(new Uint8Array(await pdf.save()), 'pdf');
  assert.match(extracted.paragraphs[0].text, /Learning improves/);
  const canvas = createCanvas(500, 200);
  canvas.getContext('2d').fillText('Visible text in a photo', 20, 50);
  const scanned = await PDFDocument.create();
  const image = await scanned.embedPng(canvas.toBuffer('image/png'));
  scanned.addPage([500, 700]).drawImage(image, { x: 0, y: 400, width: 500, height: 200 });
  let ocrCalls = 0;
  const result = await extractReference(
    new Uint8Array(await scanned.save()),
    'pdf',
    async (bytes, mime) => {
      ocrCalls++;
      assert.equal(mime, 'image/png');
      assert.deepEqual(Array.from(bytes.subarray(0, 8)), [137, 80, 78, 71, 13, 10, 26, 10]);
      return 'Learning improves when students explain their reasoning.';
    },
  );
  assert.equal(ocrCalls, 1);
  assert.equal(result.paragraphs[0].page, 1);
  assert.ok(result.warnings.some((warning) => warning.includes('OCR')));
  const blank = await PDFDocument.create();
  blank.addPage([500, 700]);
  await assert.rejects(
    extractReference(new Uint8Array(await blank.save()), 'pdf', async () => ''),
    /텍스트|사진/,
  );
});

test('a short text-only PDF page is extracted without OCR', async () => {
  const pdf = await PDFDocument.create();
  pdf.addPage([500, 700]).drawText('Learning requires practice.', { x: 40, y: 600, size: 12 });
  const result = await extractReference(await pdf.save(), 'pdf', async () => {
    assert.fail('A text-only page must not use OCR');
  });
  assert.deepEqual(result.paragraphs, [
    { ordinal: 0, page: 1, text: 'Learning requires practice.' },
  ]);
});

test('short text pages keep their text and original page number beside longer pages', async () => {
  const pdf = await PDFDocument.create();
  pdf.addPage([500, 700]).drawText('Learning requires practice.', { x: 40, y: 600, size: 12 });
  pdf.addPage([500, 700]).drawText('Students compare evidence before explaining their choices.', {
    x: 40,
    y: 600,
    size: 12,
  });
  const result = await extractReference(await pdf.save(), 'pdf', async () => {
    assert.fail('Text-only pages must not use OCR');
  });
  assert.deepEqual(
    result.paragraphs.map(({ page, text }) => ({ page, text })),
    [
      { page: 1, text: 'Learning requires practice.' },
      { page: 2, text: 'Students compare evidence before explaining their choices.' },
    ],
  );
});

test('two-column PDF warns about reading order before approval', async () => {
  const pdf = await PDFDocument.create();
  const page = pdf.addPage([600, 700]);
  for (let index = 0; index < 5; index++) {
    page.drawText(`Left passage sentence ${index} explains the claim.`, {
      x: 40,
      y: 620 - index * 30,
    });
    page.drawText(`Right passage sentence ${index} adds a detail.`, {
      x: 350,
      y: 620 - index * 30,
    });
  }
  const result = await extractReference(new Uint8Array(await pdf.save()), 'pdf');
  assert.ok(result.warnings.some((warning) => warning.includes('다단')));
});

test('a normal seven-page PDF remains approvable without deleting lines', async () => {
  const pdf = await PDFDocument.create();
  for (let pageNo = 0; pageNo < 7; pageNo++) {
    const page = pdf.addPage([600, 800]);
    for (let lineNo = 0; lineNo < 30; lineNo++) {
      page.drawText(
        `Page ${pageNo + 1} line ${lineNo + 1} explains how students evaluate evidence and revise claims.`,
        { x: 40, y: 760 - lineNo * 23, size: 10 },
      );
    }
  }
  const extracted = await extractReference(new Uint8Array(await pdf.save()), 'pdf');
  const fullText = extracted.paragraphs.map((item) => item.text).join(' ');
  assert.match(fullText, /Page 1 line 1/);
  assert.match(fullText, /Page 7 line 30/);
  assert.doesNotThrow(() =>
    prepareApproval({
      paragraphs: extracted.paragraphs,
      rightsConfirmed: true,
      questionTypes: ['content'],
    }),
  );
});

test('ZIP expansion and stored text are bounded', async () => {
  const bomb = zipSync({ 'word/document.xml': strToU8('x'.repeat(60 * 1024 * 1024 + 1)) });
  assert.throws(() => detectReferenceFormat(bomb, 'bomb.docx'), /용량|압축/);
  assert.throws(() => detectReferenceFormat(strToU8('PKbadzip'), 'bad.hwpx'));
  await assert.rejects(extractReference(strToU8('word '.repeat(41000)), 'txt'), /200,000/);
});
