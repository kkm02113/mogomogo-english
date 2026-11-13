import test from 'node:test';
import assert from 'node:assert/strict';
import { DOMMatrix, ImageData, Path2D } from '@napi-rs/canvas';
import { renderExamPdf } from '../lib/render/server.ts';
import { readTextPdf } from '../lib/format-import/text-pdf.ts';
import { defaultLayoutProfile } from '../lib/render/defaults.ts';
import { examV2Schema } from '../lib/domain/exam-v2.ts';
import { examFixture } from './fixtures/exam-v2.ts';
import { geometry } from '../scripts/render-qa-metrics.mjs';

Object.assign(globalThis, { DOMMatrix, ImageData, Path2D });

for (const [name, fragments] of [
  ['URL', ['https://example.test/' + 'widepath'.repeat(2), 'widepath'.repeat(4)]],
  ['wide word', ['W'.repeat(18), 'W'.repeat(18)]],
  ['three styled fragments', ['https://example.test/', 'widepath'.repeat(3), 'widepath'.repeat(3)]],
] as const) {
  test('a long ' + name + ' wraps across style boundaries without losing characters', async () => {
    const exam = examV2Schema.parse(examFixture());
    const question = exam.questions[0];
    question.reviewed = true;
    question.segments = fragments.map((text, index) => ({
      text,
      ...(index % 2 ? { style: 'underline' as const } : {}),
    }));
    const profile = defaultLayoutProfile(exam.settings);
    const document = await readTextPdf(await renderExamPdf(exam, 'student', profile));
    const bounds = geometry(document, profile, 'student');
    assert.equal(bounds.columnOverflowRunCount, 0);
    assert.equal(bounds.overflowRunCount, 0);
    const text = document.pages
      .flatMap((page) => page.runs.map((run) => run.text))
      .join('')
      .replace(/\s/g, '');
    assert.ok(text.includes(fragments.join('')));
    assert.ok(
      document.pages.some((page) =>
        page.segments.some(
          (line) =>
            line.y1 > (profile.page.margin.top * 72) / 25.4 &&
            Math.abs(line.y1 - line.y2) < 0.1 &&
            line.x2 - line.x1 > 30,
        ),
      ),
    );
  });
}
