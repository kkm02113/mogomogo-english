import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { layoutImportFixtures } from '../tests/fixtures/layout-import.ts';
import { renderExamPdf } from '../lib/render/server.ts';
import { importTextPdfLayout } from '../lib/format-import/import-layout.ts';

const directory = process.argv[2] ?? 'outputs/w11/fixtures';
const analyzedAt = '2026-11-19T00:00:00.000Z';
await mkdir(directory, { recursive: true });
const report = [];
for (const { id, exam, profile } of layoutImportFixtures()) {
  const pdf = await renderExamPdf(exam, 'student', profile);
  await writeFile(join(directory, id + '.pdf'), pdf);
  const start = performance.now();
  const measurement = await importTextPdfLayout(pdf, { analyzedAt });
  report.push({
    id,
    milliseconds: Math.round(performance.now() - start),
    expected: profile,
    ...measurement,
  });
}
await writeFile(join(directory, 'measurements.json'), JSON.stringify(report, null, 2) + '\n');
console.log(`합성 PDF ${report.length}개와 양식 측정 JSON 생성 완료`);
