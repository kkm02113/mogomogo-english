import assert from 'node:assert/strict';
import test from 'node:test';
import { createCanvas } from '@napi-rs/canvas';
import { PDFDocument } from 'pdf-lib';
import { importScanLayout } from '../lib/format-import/import-scan-layout.ts';
import { scanStructureWithMock } from '../lib/format-import/scan-structure.ts';
import { renderExamPdf } from '../lib/render/server.ts';
import { layoutImportFixtures } from './fixtures/layout-import.ts';
import {
  ccittScanPdf,
  imageOnlyPdf,
  rasterizeFixture,
  simulatedScan,
} from './fixtures/scan-layout.ts';

test('deskews a synthetic photo and measures its two columns and guides', async () => {
  const width = 1240;
  const height = 1754;
  const canvas = createCanvas(width, height);
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = 'white';
  ctx.fillRect(0, 0, width, height);
  ctx.translate(width / 2, height / 2);
  ctx.rotate(Math.PI / 180);
  ctx.translate(-width / 2, -height / 2);
  ctx.fillStyle = 'black';
  ctx.fillRect(90, 145, 1060, 2);
  ctx.fillRect(619, 166, 2, 1482);
  for (let y = 172; y < 1635; y += 24) {
    ctx.fillRect(90, y, 481 + (y % 11), 4);
    ctx.fillRect(645, y, 475 + (y % 9), 4);
  }
  const result = await importScanLayout(canvas.toBuffer('image/png'), { paper: 'A4' });
  assert.equal(result.profile.source.kind, 'photo');
  assert.equal(result.measurements.columns, 2);
  assert.equal(result.measurements.divider, true);
  assert.ok(Math.abs(result.measurements.skewDegrees[0] - 1) <= 0.2);
  for (const [edge, expected] of Object.entries({ left: 15, right: 15, top: 28, bottom: 18 }))
    assert.ok(Math.abs(result.measurements.marginMm[edge as 'top']! - expected) <= 3, edge);
  assert.ok(result.reviewFields.includes('page.margin.top'));
});

test('measures the 20 noisy 150-dpi Typst scans with no model or source content', async () => {
  for (const [index, { id, exam, profile }] of layoutImportFixtures().entries()) {
    const pdf = await renderExamPdf(exam, 'student', profile);
    const { canvas } = await rasterizeFixture(pdf);
    const degrees = index % 2 === 0 ? 1 : -1;
    const scanned = simulatedScan(canvas, degrees, index + 1).toBuffer('image/png');
    const result = await importScanLayout(scanned, { paper: exam.settings.paper });
    const { measurements, reviewFields } = result;
    assert.equal(measurements.columns, profile.columns.count, id);
    assert.equal(
      measurements.divider,
      profile.columns.count === 2 && profile.columns.divider.show,
      id,
    );
    assert.ok(Math.abs(measurements.skewDegrees[0] - degrees) <= 0.2, id);
    for (const edge of ['left', 'right', 'top', 'bottom'] as const) {
      assert.ok(reviewFields.includes(`page.margin.${edge}`), id);
      const resultMm = measurements.marginMm[edge];
      if (resultMm === null) {
        assert.equal(edge, 'bottom', id);
        assert.equal(measurements.divider, false, id);
        assert.equal(result.profile.page.margin.bottom, 18, id);
        assert.ok(
          Math.abs(result.profile.page.margin.bottom - profile.page.margin.bottom) <= 3,
          id,
        );
        continue;
      }
      assert.ok(
        Math.abs(resultMm - profile.page.margin[edge]) <= 3,
        `${id} ${edge} ${resultMm} / ${profile.page.margin[edge]}`,
      );
    }
    assert.equal(result.structure, null, id);
    assert.doesNotMatch(JSON.stringify(result), /data:image|모고모고 합성 조판|Students compare/);
  }
});

test('reads an image-only PDF and accepts a structural answer only through a Mock transport', async () => {
  const { exam, profile } = layoutImportFixtures()[0];
  const raster = await rasterizeFixture(await renderExamPdf(exam, 'student', profile));
  const png = simulatedScan(raster.canvas, 1, 21).toBuffer('image/png');
  const bytes = await imageOnlyPdf(png, profile.page.widthMm, profile.page.heightMm);
  let calls = 0;
  const structure = {
    columns: 'one',
    headerAlignments: ['center'],
    number: 'n)',
    points: '[n점]',
    choices: 'paren',
    givenBox: 'present',
    summaryBox: 'unknown',
    groupBox: 'absent',
  };
  const mock = scanStructureWithMock(structure);
  const result = await importScanLayout(bytes, {
    inspectStructure: async (sample) => {
      calls++;
      assert.deepEqual([...sample.subarray(0, 8)], [137, 80, 78, 71, 13, 10, 26, 10]);
      return mock(sample);
    },
  });
  assert.equal(result.profile.source.kind, 'scan-pdf');
  assert.equal(result.profile.source.pages, 1);
  assert.equal(result.measurements.columns, 2);
  assert.equal(result.measurements.widthMm, 210);
  assert.deepEqual(result.structure, structure);
  assert.ok(result.notices.includes('SCAN_STRUCTURE_DISAGREES'));
  assert.ok(result.reviewFields.includes('choices.marker'));
  assert.ok(result.reviewFields.includes('page.widthMm'));
  assert.equal(result.profile.choices.marker, 'circled');
  assert.equal(calls, 1);
  assert.doesNotMatch(JSON.stringify(result), /data:image\/|모고모고 합성 조판/);

  const rejected = await importScanLayout(png, {
    inspectStructure: scanStructureWithMock({ ...structure, marginMm: 14, sourceText: 'SENTINEL' }),
  });
  assert.equal(rejected.structure, null);
  assert.ok(rejected.notices.includes('PHOTO_PAPER_ASSUMED'));
  assert.ok(rejected.notices.includes('SCAN_STRUCTURE_UNAVAILABLE'));
  assert.doesNotMatch(JSON.stringify(rejected), /SENTINEL/);
});

test('decodes a CCITT scan using the bundled PDF.js decoder', async () => {
  const result = await importScanLayout(await ccittScanPdf());
  assert.equal(result.measurements.columns, 2);
  assert.equal(result.measurements.divider, true);
});

test('rejects landscape PDFs at the raster step', async () => {
  const pdf = await PDFDocument.create();
  pdf.addPage([842, 595]);
  await assert.rejects(rasterizeFixture(await pdf.save()), { code: 'SCAN_PAGE_SIZE' });
});

test('accepts supported photo codecs and rejects blank or out-of-range inputs', async () => {
  const canvas = createCanvas(630, 891);
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  await assert.rejects(importScanLayout(canvas.toBuffer('image/png')), {
    code: 'SCAN_NO_LAYOUT',
  });
  for (let y = 110; y < 750; y += 18) {
    ctx.fillStyle = '#151515';
    ctx.fillRect(45, y, 535 - (y % 35), 3);
  }
  const photos = [canvas.toBuffer('image/jpeg'), canvas.toBuffer('image/webp')];
  for (const photo of photos) {
    const result = await importScanLayout(photo, { paper: 'B4' });
    assert.equal(result.profile.source.kind, 'photo');
    assert.equal(result.measurements.widthMm, 257);
    assert.equal(result.measurements.columns, 1);
    assert.ok(result.reviewFields.includes('page.widthMm'));
  }

  const oversized = Uint8Array.from(canvas.toBuffer('image/png').subarray(0, 24));
  const header = new DataView(oversized.buffer);
  header.setUint32(16, 7000);
  header.setUint32(20, 7000);
  await assert.rejects(importScanLayout(oversized), { code: 'SCAN_PIXEL_LIMIT' });
  await assert.rejects(importScanLayout(new Uint8Array([0, 1, 2, 3])), { code: 'SCAN_INVALID' });
});

test('estimates the bottom margin from an isolated footer and leaves missing evidence unset', async () => {
  const width = 1240;
  const height = 1754;
  const canvas = createCanvas(width, height);
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = 'white';
  ctx.fillRect(0, 0, width, height);
  ctx.fillStyle = 'black';
  ctx.fillRect(90, 140, 1060, 2);
  for (let y = 172; y < 1560; y += 24) ctx.fillRect(92, y, 850 + (y % 14), 4);
  const withoutFooter = await importScanLayout(canvas.toBuffer('image/png'));
  assert.equal(withoutFooter.measurements.marginMm.bottom, null);

  const footerTop = height - ((24 - 4) * height) / 297;
  ctx.fillRect(width / 2 - 18, footerTop, 36, 14);
  const result = await importScanLayout(canvas.toBuffer('image/png'));
  assert.notEqual(result.measurements.marginMm.bottom, null);
  assert.ok(Math.abs(result.measurements.marginMm.bottom! - 24) <= 1);
  assert.ok(result.reviewFields.includes('page.margin.bottom'));
});
