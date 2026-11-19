import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { importScanLayout } from '../lib/format-import/import-scan-layout.ts';
import { renderExamPdf } from '../lib/render/server.ts';
import { layoutImportFixtures } from '../tests/fixtures/layout-import.ts';
import { imageOnlyPdf, rasterizeFixture, simulatedScan } from '../tests/fixtures/scan-layout.ts';

const directory = process.argv[2] ?? 'outputs/w11-scan/fixtures';
await mkdir(directory, { recursive: true });
const report = [];
for (const [index, { id, exam, profile }] of layoutImportFixtures().entries()) {
  const pdf = await renderExamPdf(exam, 'student', profile);
  const { canvas } = await rasterizeFixture(pdf);
  const tilt = index % 2 === 0 ? 1 : -1;
  const image = simulatedScan(canvas, tilt, index + 1).toBuffer('image/png');
  await writeFile(join(directory, id + '.png'), image);
  const start = performance.now();
  const result = await importScanLayout(image, {
    paper: exam.settings.paper,
    analyzedAt: '2026-11-19T00:00:00.000Z',
  });
  report.push({
    id,
    expected: {
      tilt,
      columns: profile.columns.count,
      divider: profile.columns.count === 2 && profile.columns.divider.show,
      marginMm: profile.page.margin,
    },
    ...result,
    milliseconds: Math.round(performance.now() - start),
  });
  if (id === 'layout-03')
    await writeFile(
      join(directory, 'layout-03-scan.pdf'),
      await imageOnlyPdf(image, profile.page.widthMm, profile.page.heightMm),
    );
}
await writeFile(join(directory, 'measurements.json'), JSON.stringify(report, null, 2) + '\n');
console.log(`합성 스캔 ${report.length}개와 수치 리포트 생성 완료`);
