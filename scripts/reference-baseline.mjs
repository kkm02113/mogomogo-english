import { readFile, readdir, mkdir, writeFile } from 'node:fs/promises';
import { dirname, extname, isAbsolute, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { readTextPdf } from '../lib/format-import/text-pdf.ts';
import { measureDocumentLayout } from '../lib/format-import/measure-text-pdf.ts';
import { parseAnswerKey } from '../lib/calibration/answer-key.ts';
import { readReadingItems } from '../lib/calibration/reading-items.ts';
import { buildCalibration } from '../lib/calibration/build.ts';

const root = fileURLToPath(new URL('../', import.meta.url));
const hash = (bytes) => createHash('sha256').update(bytes).digest('hex');

function argumentsFor(defaultOutput) {
  const options = {
    inputDir: resolve(root, 'private/reference-exams'),
    output: resolve(root, defaultOutput),
  };
  const args = process.argv.slice(2);
  for (let i = 0; i < args.length; i += 2) {
    if (
      !['--input-dir', '--output'].includes(args[i]) ||
      !args[i + 1] ||
      args[i + 1].startsWith('--')
    )
      throw new Error('INVALID_ARGUMENTS');
    options[args[i] === '--input-dir' ? 'inputDir' : 'output'] = resolve(args[i + 1]);
  }
  const outputFromInput = relative(options.inputDir, options.output);
  const outsideInput =
    outputFromInput === '..' ||
    outputFromInput.startsWith(`..${sep}`) ||
    isAbsolute(outputFromInput);
  if (!outsideInput || extname(options.output) !== extname(defaultOutput))
    throw new Error('READ_ONLY_INPUT');
  return options;
}

async function analyze(inputDir) {
  const names = (await readdir(inputDir)).filter((name) => name.endsWith('-questions.pdf')).sort();
  if (names.length < 3 || names.length > 99) throw new Error('REFERENCE_INPUT_REQUIRED');
  const sources = [],
    layouts = [];
  for (const [index, name] of names.entries()) {
    const questionBytes = await readFile(resolve(inputDir, name));
    const answerBytes = await readFile(
      resolve(inputDir, name.replace(/-questions\.pdf$/, '-answers.pdf')),
    );
    const question = await readTextPdf(questionBytes);
    const answer = await readTextPdf(answerBytes);
    const key = parseAnswerKey(answer);
    const code = `r${String(index + 1).padStart(2, '0')}`;
    layouts.push({ code, measurement: measureDocumentLayout(question) });
    sources.push({
      code,
      questionSha256: hash(questionBytes),
      answerSha256: hash(answerBytes),
      questionPages: question.pages.length,
      answerPages: answer.pages.length,
      answerKeyCount: key.size,
      items: readReadingItems(question, key),
    });
  }
  return { layouts, calibration: buildCalibration(sources) };
}

/** Only fixed codes and counts reach stdout/stderr; errors never expose PDF text or paths. */
export async function runReferenceBaseline(defaultOutput, render) {
  try {
    const options = argumentsFor(defaultOutput);
    const result = await analyze(options.inputDir);
    const output = await render(result);
    await mkdir(dirname(options.output), { recursive: true });
    await writeFile(options.output, output);
    process.stdout.write(`REFERENCE_BASELINE_OK ${result.layouts.length}\n`);
  } catch {
    process.stderr.write('REFERENCE_BASELINE_FAILED\n');
    process.exitCode = 1;
  }
}
