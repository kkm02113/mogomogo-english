import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, readFile, rm, readdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { createHash } from 'node:crypto';
import { PDFDocument, StandardFonts } from 'pdf-lib';
import { format, resolveConfig } from 'prettier';
import { calibrationSchema } from '../lib/calibration/build.ts';

const exec = promisify(execFile);
const digest = (bytes: Uint8Array) => createHash('sha256').update(bytes).digest('hex');
async function ownPdf(answer = false) {
  const pdf = await PDFDocument.create();
  const page = pdf.addPage([600, 800]);
  const font = await pdf.embedFont(StandardFonts.TimesRoman);
  const lines = answer
    ? ['SYNTHETIC_PRIVATE_SENTINEL', '1 2 3 4 5']
    : [
        '18. Select an answer.',
        'SYNTHETIC_PRIVATE_SENTINEL birds share ideas.',
        'They build quiet tools.',
        '19. Select an answer.',
        'Small teams build useful tools.',
      ];
  lines.forEach((text, i) =>
    page.drawText(text, { x: i > 2 ? 330 : 40, y: 650 - (i % 3) * 20, font, size: 12 }),
  );
  return pdf.save();
}
test('both offline CLIs are deterministic, preserve inputs and cannot serialize source text', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'mogomogo-w1-cli-'));
  const inputDir = join(dir, 'input');
  const files = new Map<string, string>();
  try {
    await mkdir(inputDir);
    for (let i = 1; i <= 3; i++)
      for (const kind of ['questions', 'answers']) {
        const name = `reference-${i}-${kind}.pdf`;
        const bytes = await ownPdf(kind === 'answers');
        await writeFile(join(inputDir, name), bytes);
        files.set(name, digest(bytes));
      }
    for (const [script, extension] of [
      ['measure-reference-layout', 'md'],
      ['build-calibration', 'json'],
    ]) {
      const outputs: string[] = [];
      for (let run = 0; run < 2; run++) {
        const output = join(dir, `${script}-${run}.${extension}`);
        const result = await exec(process.execPath, [
          '--experimental-strip-types',
          resolve(`scripts/${script}.mjs`),
          '--input-dir',
          inputDir,
          '--output',
          output,
        ]);
        assert.equal(result.stdout, 'REFERENCE_BASELINE_OK 3\n');
        assert.equal(
          `${result.stdout}${result.stderr}`.includes('SYNTHETIC_PRIVATE_SENTINEL'),
          false,
        );
        outputs.push(await readFile(output, 'utf8'));
      }
      assert.equal(outputs[0], outputs[1]);
      assert.equal(outputs[0].includes('SYNTHETIC_PRIVATE_SENTINEL'), false);
      if (extension === 'json') {
        assert.equal(calibrationSchema.safeParse(JSON.parse(outputs[0])).success, true);
        assert.ok(
          outputs[0] ===
            (await format(outputs[0], {
              ...(await resolveConfig(resolve('data/calibration/high2-reading.json'))),
              parser: 'json',
            })),
        );
      }
    }
    await assert.rejects(
      exec(process.execPath, [
        '--experimental-strip-types',
        resolve('scripts/build-calibration.mjs'),
        '--input-dir',
        inputDir,
        '--output',
        join(inputDir, 'forbidden.json'),
      ]),
    );
    assert.equal((await readdir(inputDir)).includes('forbidden.json'), false);
    await assert.rejects(
      exec(process.execPath, [
        '--experimental-strip-types',
        resolve('scripts/build-calibration.mjs'),
        '--input-dir',
        inputDir,
        '--output',
        join(inputDir, '..forbidden.json'),
      ]),
    );
    assert.equal((await readdir(inputDir)).includes('..forbidden.json'), false);
    for (const [name, hash] of files)
      assert.equal(digest(await readFile(join(inputDir, name))), hash);
    assert.equal((await readdir(inputDir)).filter((name) => name.endsWith('.pdf')).length, 6);
    await writeFile(join(inputDir, 'reference-1-questions.pdf'), 'FORBIDDEN_PARSE_ERROR_TEXT');
    await assert.rejects(
      exec(process.execPath, [
        '--experimental-strip-types',
        resolve('scripts/build-calibration.mjs'),
        '--input-dir',
        inputDir,
        '--output',
        join(dir, 'bad.json'),
      ]),
      (error: unknown) => {
        const result = error as { stdout: string; stderr: string };
        assert.equal(result.stdout, '');
        assert.match(result.stderr, /REFERENCE_BASELINE_FAILED/);
        assert.equal(result.stderr.includes('FORBIDDEN_PARSE_ERROR_TEXT'), false);
        assert.equal(result.stderr.includes(dir), false);
        return true;
      },
    );
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
