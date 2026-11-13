import test from 'node:test';
import assert from 'node:assert/strict';
import { PDFDocument } from 'pdf-lib';
import { toExamV2 } from '../lib/exam.ts';
import { renderExamPdf } from '../lib/render/server.ts';
import { createSampleExam } from '../lib/sample.ts';

test('reviewed legacy sample converts to a printable A4 document', async () => {
  const exam = createSampleExam();
  await assert.rejects(renderExamPdf(toExamV2(exam), 'student'));
  exam.questions.forEach((question) => (question.reviewed = true));
  const pdf = await PDFDocument.load(await renderExamPdf(toExamV2(exam), 'student'));
  assert.ok(pdf.getPageCount() >= 1);
  assert.ok(Math.abs(pdf.getPage(0).getWidth() - 595.28) < 0.2);
});
