import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { PDFDocument } from 'pdf-lib';
import { buildPdf } from '../lib/pdf.ts';
import { createSampleExam } from '../lib/sample.ts';
test('PDF requires review and creates A4 student/answer documents with embedded Korean font', async () => {
  const exam = createSampleExam();
  const font = await readFile(new URL('../public/fonts/NanumGothic-Regular.ttf', import.meta.url));
  await assert.rejects(buildPdf(exam, false, font));
  exam.questions.forEach((q) => (q.reviewed = true));
  for (const answers of [false, true]) {
    const bytes = await buildPdf(exam, answers, font);
    const pdf = await PDFDocument.load(bytes);
    assert(pdf.getPageCount() >= 1);
    for (const p of pdf.getPages()) {
      assert(Math.abs(p.getWidth() - 595.28) < 0.1);
      assert(Math.abs(p.getHeight() - 841.89) < 0.1);
    }
    assert(bytes.length > 10000);
  }
});
