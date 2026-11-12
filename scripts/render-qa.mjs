// Synthetic artifacts only. Never point this script at uploaded or private PDFs.
import assert from 'node:assert/strict';
import { mkdir, writeFile, readdir, unlink } from 'node:fs/promises';
import { resolve } from 'node:path';
import { semanticSnapshot, geometry, w1Comparison, round, pt } from './render-qa-metrics.mjs';
export { semanticSnapshot } from './render-qa-metrics.mjs';
import { pathToFileURL } from 'node:url';
import { execFileSync } from 'node:child_process';
import { DOMMatrix, ImageData, Path2D } from '@napi-rs/canvas';
import { renderExamPdf } from '../lib/render/server.ts';
import { defaultLayoutProfile } from '../lib/render/defaults.ts';
import { readTextPdf } from '../lib/format-import/text-pdf.ts';
import { measureDocumentLayout } from '../lib/format-import/measure-text-pdf.ts';
import {
  hiddenExplanation,
  hiddenEvidence,
  freeAnswer,
  renderTypeIds,
  representativeRenderExams,
  typeRenderExam,
} from '../tests/fixtures/render-exams.ts';

Object.assign(globalThis, { DOMMatrix, ImageData, Path2D });
const output = resolve('outputs/w3-implementation');

async function artifact(name, exam, variant, profile = defaultLayoutProfile(exam.settings)) {
  const start = performance.now();
  const bytes = await renderExamPdf(exam, variant, profile);
  const document = await readTextPdf(bytes);
  const text = document.pages.flatMap((p) => p.runs.map((r) => r.text)).join(' ');
  const path = resolve(output, `${name}.pdf`);
  await writeFile(path, bytes);
  for (const file of await readdir(output))
    if (file.startsWith(`${name}-`) && /-\d+\.png$/.test(file)) await unlink(resolve(output, file));
  execFileSync('pdftoppm', ['-scale-to', '1000', '-png', path, path.slice(0, -4)], {
    stdio: 'pipe',
  });
  const result = {
    file: path,
    pages: document.pages.length,
    bytes: bytes.length,
    renderAndInspectMs: round(performance.now() - start),
    geometry: geometry(document, profile, variant),
    dimensionsMm: document.pages.map((p) => [round(p.width / pt(1)), round(p.height / pt(1))]),
    symbols: Object.fromEntries(
      ['①', '②', '③', '④', '⑤'].map((s) => [s, text.split(s).length - 1]),
    ),
    forbiddenBrandCount: (text.match(/교육청|평가원|전국\s*연합\s*학력\s*평가|EBSi/gi) || [])
      .length,
    answerLeakCount:
      variant === 'student'
        ? [hiddenExplanation, hiddenEvidence, freeAnswer].filter((token) => text.includes(token))
            .length
        : 0,
    teacherExplanationCount: text.split(hiddenExplanation).length - 1,
    teacherEvidenceCount: text.split(hiddenEvidence).length - 1,
    continuationCount: text.split('다음 쪽에 계속').length - 1,
    worksheetEndingPresent: name.startsWith('worksheet') ? text.includes('END_WORKSHEET') : null,
    measured: measureDocumentLayout(document),
  };
  assert.equal(result.geometry.overflowRunCount, 0, `${name}: glyph overflow`);
  assert.equal(result.geometry.columnOverflowRunCount, 0, `${name}: column overflow`);
  assert.equal(result.forbiddenBrandCount, 0, `${name}: official branding`);
  assert.equal(result.answerLeakCount, 0, `${name}: teacher data in student PDF`);
  assert.ok(
    result.dimensionsMm.every(
      ([w, h]) =>
        Math.abs(w - profile.page.widthMm) < 0.02 && Math.abs(h - profile.page.heightMm) < 0.02,
    ),
    `${name}: paper dimensions`,
  );
  return { result, document, text };
}

async function main() {
  await mkdir(output, { recursive: true });
  const snapshots = {};
  if (!process.argv.includes('--artifacts-only')) {
    for (const type of renderTypeIds) {
      const bytes = await renderExamPdf(typeRenderExam(type), 'student');
      const document = await readTextPdf(bytes);
      snapshots[type] = semanticSnapshot(document);
      const file = resolve(output, `type-${type.replace(':', '-')}.pdf`);
      await writeFile(file, bytes);
      execFileSync('pdftoppm', ['-scale-to', '1000', '-png', file, file.slice(0, -4)], {
        stdio: 'pipe',
      });
    }
    await writeFile(
      resolve(output, 'render-types.candidate.json'),
      JSON.stringify(snapshots, null, 2) + '\n',
    );
  }
  if (process.argv.includes('--snapshots-only')) return;
  const fixtures = representativeRenderExams();
  const results = [];
  let mockMeasurement;
  for (const variant of ['student', 'answer-key', 'teacher']) {
    const { result } = await artifact(`mock28-${variant}`, fixtures.mock28, variant);
    if (variant === 'student') mockMeasurement = result.measured;
    if (variant === 'teacher') {
      assert.equal(result.teacherExplanationCount, 28);
      assert.equal(result.teacherEvidenceCount, 28);
    }
    results.push(result);
  }
  for (const key of ['shared5', 'worksheet']) {
    const profile = defaultLayoutProfile(
      fixtures[key].settings,
      key === 'worksheet' ? 'worksheet' : 'mock',
    );
    const { result } = await artifact(`${key}-student`, fixtures[key], 'student', profile);
    if (key === 'worksheet') assert.equal(result.worksheetEndingPresent, true);
    results.push(result);
  }
  const sixty = await artifact('sixty-answer-key', fixtures.sixty, 'answer-key');
  assert.equal(sixty.result.pages, 1);
  results.push(sixty.result);
  const custom = defaultLayoutProfile(fixtures.shared5.settings);
  custom.page = {
    widthMm: 257,
    heightMm: 364,
    margin: { top: 28, bottom: 18, left: 20, right: 20 },
  };
  custom.columns.count = 1;
  custom.footer.pageNumber = '- n -';
  custom.choices.marker = 'alpha';
  custom.type.body = { family: 'sans', sizePt: 10, leading: 16 };
  custom.metrics.bodyIndentMm = 5.5;
  custom.groupHeader.boxed = true;
  const alternate = await artifact('custom-b4-one-column', fixtures.shared5, 'student', custom);
  alternate.result.customFooterMatches = alternate.text.includes('- 1 -');
  const runs = alternate.document.pages[0].runs.filter((run) => run.size === 10);
  const first = runs.find((run) => run.text.trimStart().startsWith('A class'));
  assert.ok(first, 'custom first body line missing');
  const nextBaseline = Math.min(
    ...runs.filter((run) => run.baseline > first.baseline + 1).map((run) => run.baseline),
  );
  const nextX = Math.min(
    ...runs.filter((run) => Math.abs(run.baseline - nextBaseline) < 0.1).map((run) => run.x),
  );
  alternate.result.bodyProbe = {
    sizePt: first.size,
    leadingPt: round(nextBaseline - first.baseline),
    firstIndentMm: round((first.x - nextX) / pt(1)),
  };
  assert.equal(alternate.result.bodyProbe.leadingPt, 16);
  assert.equal(alternate.result.bodyProbe.firstIndentMm, 5.5);
  results.push(alternate.result);
  const comparison = await w1Comparison(mockMeasurement);
  await writeFile(
    resolve(output, 'qa-summary.json'),
    JSON.stringify(
      {
        syntheticOnly: true,
        tolerancePt: 1,
        results,
        w1Comparison: comparison,
        unresolved: [
          'PHYSICAL_PRINT_SCALE',
          'LINE_ROLE_REVIEW',
          'CROSS_PAGE_FLOW_REVIEW',
          'POINTS_POSITION_REVIEW',
          'BOX_ROLE_REVIEW',
        ],
      },
      null,
      2,
    ) + '\n',
  );
  assert.ok(alternate.result.customFooterMatches, 'custom footer must match literal - 1 -');
  assert.ok(
    comparison.every((r) => !['outside-1pt', 'category-mismatch'].includes(r.status)),
    'direct W1 metrics exceeded ±1pt',
  );
  console.log(
    JSON.stringify({
      artifacts: results.length,
      pages: results.reduce((n, r) => n + r.pages, 0),
      summary: resolve(output, 'qa-summary.json'),
    }),
  );
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href)
  await main();
