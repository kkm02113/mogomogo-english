import test from 'node:test';
import assert from 'node:assert/strict';
import { PDFDocument, StandardFonts } from 'pdf-lib';
import { createCanvas } from '@napi-rs/canvas';
import { importTextPdfLayout } from '../lib/format-import/import-layout.ts';
import { renderExamPdf } from '../lib/render/server.ts';
import { layoutImportFixtures } from './fixtures/layout-import.ts';

test('imports measured PDF rules without retaining original text, fonts or branding', async () => {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.TimesRoman);
  for (let p = 1; p <= 2; p++) {
    const page = doc.addPage([600, 840]);
    const put = (text: string, x: number, y: number, size = 11) =>
      page.drawText(text, { x, y, size, font });
    put('EBSi UNIQUE_SOURCE_HEADER', 210, 810, 18);
    page.drawLine({ start: { x: 40, y: 775 }, end: { x: 560, y: 775 }, thickness: 0.6 });
    page.drawLine({ start: { x: 300, y: 760 }, end: { x: 300, y: 54 }, thickness: 0.4 });
    for (const [i, x] of [40, 310].entries()) {
      put(`${p * 2 + i}) Choose the clearest idea.`, x, 744, 12);
      put('SYNTHETIC_BODY_PRIVATE offers a careful reading.', x, 722);
      put('Students compare the evidence.', x, 706);
      for (const [index, marker] of ['(1)', '(2)', '(3)', '(4)', '(5)'].entries())
        put(marker + ' Answer option', x, 672 - 14 * index);
    }
    put(`${p} / 2`, 290, 23, 9);
  }
  const bytes = await doc.save();
  const result = await importTextPdfLayout(bytes, { analyzedAt: '2026-11-19T00:00:00.000Z' });
  const { profile } = result;
  assert.equal(profile.columns.count, 2);
  assert.equal(profile.columns.divider.show, true);
  assert.ok(Math.abs(profile.columns.gapMm - (20 * 25.4) / 72) < 1);
  assert.equal(profile.type.number.format, 'n)');
  assert.equal(profile.choices.marker, 'paren');
  assert.equal(profile.points.format, 'none');
  assert.equal(profile.footer.pageNumber, 'n/total');
  assert.equal(profile.header.lines[0].template, '{제목}');
  assert.ok(result.notices.includes('OFFICIAL_HEADER_REPLACED'));
  assert.ok(result.reviewFields.includes('boxes.givenSentence'));
  assert.doesNotMatch(
    JSON.stringify(result),
    /EBSi|UNIQUE_SOURCE_HEADER|SYNTHETIC_BODY_PRIVATE|TimesRoman/,
  );
});

test('a scan without text needs a separate import path', async () => {
  const doc = await PDFDocument.create();
  doc.addPage([600, 840]);
  await assert.rejects(importTextPdfLayout(await doc.save()), { code: 'NO_TEXT_LAYER' });
});

test('mixed paper sizes and damaged input produce fixed error codes', async () => {
  const doc = await PDFDocument.create();
  for (const size of [
    [600, 840],
    [595, 835],
  ] as const) {
    doc.addPage([...size]).drawText('Synthetic page');
  }
  await assert.rejects(importTextPdfLayout(await doc.save()), { code: 'MIXED_PAGE_SIZE' });
  await assert.rejects(importTextPdfLayout(new TextEncoder().encode('Synthetic input')), {
    code: 'PDF_INVALID',
  });
});

test('measures and rebuilds 20 Typst fixture layouts', async () => {
  const analyzedAt = '2026-11-19T00:00:00.000Z';
  for (const { id, exam, profile: expected } of layoutImportFixtures()) {
    const bytes = await renderExamPdf(exam, 'student', expected);
    const { profile, blueprint, reviewFields } = await importTextPdfLayout(bytes, { analyzedAt });
    const near = (field: string, actual: number, expected: number, tolerance: number) =>
      assert.ok(
        Math.abs(actual - expected) <= tolerance,
        `${id}: ${field} ${actual} / ${expected}`,
      );
    near('width', profile.page.widthMm, expected.page.widthMm, 1);
    near('height', profile.page.heightMm, expected.page.heightMm, 1);
    for (const edge of ['left', 'right', 'top', 'bottom'] as const) {
      if ((edge === 'top' || edge === 'bottom') && !expected.columns.divider.show)
        assert.ok(reviewFields.includes(`page.margin.${edge}`), id);
      near(edge, profile.page.margin[edge], expected.page.margin[edge], 1);
    }
    assert.equal(profile.columns.count, expected.columns.count, id);
    assert.equal(profile.columns.divider.show, expected.columns.divider.show, id);
    if (expected.columns.count === 2) near('gap', profile.columns.gapMm, expected.columns.gapMm, 1);
    if (expected.columns.divider.show)
      near('divider', profile.columns.divider.widthPt, expected.columns.divider.widthPt, 0.1);
    for (const field of ['body', 'stem', 'number'] as const)
      near(field, profile.type[field].sizePt, expected.type[field].sizePt, 0.5);
    near('leading', profile.type.body.leading, expected.type.body.leading, 0.5);
    assert.equal(profile.type.body.family, expected.type.body.family, id);
    assert.equal(profile.type.number.format, expected.type.number.format, id);
    assert.equal(profile.choices.marker, expected.choices.marker, id);
    assert.equal(profile.points.format, expected.points.format, id);
    assert.equal(profile.footer.pageNumber, expected.footer.pageNumber, id);
    assert.deepEqual(profile.boxes, expected.boxes, id);
    assert.deepEqual(profile.groupHeader, expected.groupHeader, id);
    assert.deepEqual(
      blueprint.map(({ typeId }) => typeId),
      exam.questions.map(({ typeId }) => typeId),
      id,
    );
    if (id === 'layout-03') {
      const rebuilt = await renderExamPdf(exam, 'student', profile);
      const measured = await importTextPdfLayout(rebuilt, { analyzedAt });
      near('rebuilt column gap', measured.profile.columns.gapMm, profile.columns.gapMm, 1);
      assert.deepEqual(measured.blueprint, blueprint);
    }
  }
});

test('keeps choices with the right-column question when the divider is off center', async () => {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.TimesRoman);
  const page = doc.addPage([600, 840]);
  const put = (text: string, x: number, y: number) => page.drawText(text, { x, y, size: 11, font });
  put('Synthetic two-column test', 190, 805);
  page.drawLine({ start: { x: 35, y: 775 }, end: { x: 515, y: 775 }, thickness: 0.6 });
  page.drawLine({ start: { x: 275, y: 760 }, end: { x: 275, y: 54 }, thickness: 0.4 });
  put('1. Choose an idea.', 35, 744);
  put('2.', 285, 744);
  put('Choose the best summary.', 305, 744);
  for (let i = 1; i <= 5; i++) put(`(${i}) An answer choice`, 285, 700 - 14 * i);

  const { profile } = await importTextPdfLayout(await doc.save());
  assert.equal(profile.columns.count, 2);
  assert.equal(profile.choices.marker, 'paren');
});

test('a scanned body with selectable margins is distinct from a digital page', async () => {
  const doc = await PDFDocument.create();
  const canvas = createCanvas(120, 168);
  canvas.getContext('2d').fillText('Synthetic raster body', 10, 60);
  const image = await doc.embedPng(canvas.toBuffer('image/png'));
  const scanned = doc.addPage([600, 840]);
  scanned.drawImage(image, { x: 0, y: 0, width: 600, height: 840 });
  scanned.drawText('Synthetic footer and page number 1', { x: 30, y: 20, size: 10 });
  await assert.rejects(importTextPdfLayout(await doc.save()), { code: 'NO_TEXT_LAYER' });

  const digital = doc.addPage([600, 840]);
  digital.drawImage(image, { x: 10, y: 10, width: 100, height: 100 });
  digital.drawText('A synthetic digital question body remains selectable.', {
    x: 50,
    y: 590,
    size: 11,
  });
  await assert.rejects(importTextPdfLayout(await doc.save()), { code: 'MIXED_TEXT_LAYER' });

  const textOnly = await PDFDocument.create();
  const [copied] = await textOnly.copyPages(doc, [1]);
  textOnly.addPage(copied);
  assert.equal((await importTextPdfLayout(await textOnly.save())).profile.source.kind, 'text-pdf');
});
