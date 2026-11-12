import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { renderExamPdf } from '../lib/render/server.ts';
import { readTextPdf } from '../lib/format-import/text-pdf.ts';
import { semanticSnapshot } from '../scripts/render-qa.mjs';
import { renderTypeIds, typeRenderExam } from './fixtures/render-exams.ts';

test('all 20 native and 6 legacy types preserve actual PDF text and geometry', async () => {
  const path = new URL('./snapshots/render-types.json', import.meta.url);
  const golden = await readFile(path, 'utf8').catch(() => null);
  assert.ok(golden, 'Reviewed actual-PDF snapshot fixture is missing');
  const expected = JSON.parse(golden);
  assert.deepEqual(Object.keys(expected).sort(), [...renderTypeIds].sort());
  for (const type of renderTypeIds) {
    const document = await readTextPdf(await renderExamPdf(typeRenderExam(type), 'student'));
    assert.deepEqual(semanticSnapshot(document), expected[type], `${type} PDF layout changed`);
  }
});
