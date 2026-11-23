import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DOMMatrix, ImageData, Path2D } from '@napi-rs/canvas';
import { readTextPdf, type TextPdfDocument } from '../lib/format-import/text-pdf.ts';
import { defaultExamLayoutProfile, defaultLayoutProfile } from '../lib/render/defaults.ts';
import { prepareRenderDocument } from '../lib/render/document.ts';
import { schoolPassageRuns } from '../lib/render/school-passage.ts';
import { renderExamPdf } from '../lib/render/server.ts';
import { generateSchoolExam } from '../lib/school/photo-questions.ts';

Object.assign(globalThis, { DOMMatrix, ImageData, Path2D });

const reading =
  'Garden volunteers compared soil temperatures across several locations before planting. Students recorded readings at different times to account for the changing afternoon sunlight. The recorded measurements helped them establish practical conditions for their growing project. The group considered how stronger afternoon winds might affect decisions about which seedlings to protect. They repeated the observations after the weather changed to verify that their findings remained consistent.';

test('a long single-block passage is divided at sentence boundaries without changing its words', () => {
  const source = reading + ' ' + reading;
  const runs = schoolPassageRuns(source);
  assert.ok(runs.some(({ break: kind }) => kind === 'paragraph'));
  assert.equal(runs.map(({ text }) => text || ' ').join(''), source);
  for (const run of runs.filter(({ text }) => text)) assert.ok(run.text.endsWith('.'));
});

function schoolExam(passages = [reading]) {
  const exam = generateSchoolExam(
    passages.map((text, index) => ({ id: 'passage-' + index, text, confirmed: true })),
  );
  for (const q of exam.questions) q.reviewed = true;
  return exam;
}

test('an imported layout retains its own rendering settings for a school exam', () => {
  const exam = schoolExam();
  const profile = defaultExamLayoutProfile(exam);
  assert.equal(profile.family, 'worksheet');
  assert.equal(prepareRenderDocument(exam, 'student', profile).school, true);
  profile.source.pages = 1;
  assert.equal(prepareRenderDocument(exam, 'student', profile).school, undefined);
});

function position(document: TextPdfDocument, marker: string) {
  for (const page of document.pages) {
    const run = page.runs.find((item) => item.text.includes(marker));
    if (run) return { ...run, page: page.number };
  }
  assert.fail('Missing PDF text marker ' + marker);
}

test('school PDFs keep inline blanks on one line and preserve source line breaks', async () => {
  const exam = schoolExam([
    reading +
      '\n\nPARAGRAPHSTART A second part of the garden study prepared the ground for review.\nNEXTMANUALLINE Each group discussed how to record any unexpected observations.',
  ]);
  const writing = exam.questions.find((q) => !q.choices.length)!;
  writing.segments = [
    { text: 'INLINEBEFORE ' },
    { text: '', style: 'blank' },
    { text: ' INLINEAFTER.' },
  ];
  const document = await readTextPdf(await renderExamPdf(exam, 'student'));

  const before = position(document, 'INLINEBEFORE');
  const after = position(document, 'INLINEAFTER');
  assert.equal(before.page, after.page);
  assert.ok(Math.abs(before.baseline - after.baseline) < 0.5, 'blank must stay inline');
  assert.ok(after.x > before.x + before.width + 35, 'blank must leave writing space');

  const first = position(document, 'PARAGRAPHSTART');
  const next = position(document, 'NEXTMANUALLINE');
  assert.ok(next.baseline > first.baseline + 10, 'explicit newline must be visible');
  assert.ok(first.x > next.x + 4, 'a new paragraph is indented beyond a manual line break');
  assert.ok(
    document.pages.some((page) => page.rectangles.length >= 1),
    'passage needs a frame',
  );
});

test('an oversized school question can continue without clipping or dropping choices', async () => {
  const exam = schoolExam();
  exam.questions[0].stem = 'OVERSIZESTEM';
  exam.questions[0].choices = exam.questions[0].choices.map(
    (_, index) => (reading + ' ').repeat(3) + ' OVERSIZEEND' + index,
  );
  const document = await readTextPdf(await renderExamPdf(exam, 'student'));
  assert.ok(position(document, 'OVERSIZESTEM').page < position(document, 'OVERSIZEEND4').page);
  for (const page of document.pages) {
    for (const run of page.runs) {
      assert.ok(run.y >= 0 && run.y + run.height <= page.height);
      assert.ok(run.x >= 0 && run.x + run.width <= page.width);
    }
  }
});

test('a school question that fits a page retains all choices together and wraps with an indent', async () => {
  const exam = schoolExam([
    reading,
    reading.replace('Garden', 'Workshop'),
    reading.replace('Garden', 'Forest'),
  ]);
  const choiceQuestions = exam.questions.filter((q) => q.choices.length);
  choiceQuestions.forEach((question, index) => {
    question.stem = 'QUESTIONTOKEN' + index;
    question.choices = question.choices.map(
      (_, choice) =>
        `START${index}OPTION${choice} ${reading.slice(0, 340)} END${index}OPTION${choice}`,
    );
  });
  const document = await readTextPdf(await renderExamPdf(exam, 'student'));
  for (const [index, question] of choiceQuestions.entries()) {
    const stem = position(document, question.stem);
    for (let choice = 0; choice < 5; choice++) {
      const start = position(document, `START${index}OPTION${choice}`);
      const end = position(document, `END${index}OPTION${choice}`);
      assert.equal(start.page, stem.page);
      assert.equal(end.page, stem.page, 'all options of a fitting question must stay together');
    }
  }
  const marker = position(document, '①');
  const first = position(document, 'START0OPTION0');
  const nextLine = document.pages[marker.page - 1].runs.find(
    (run) => run.baseline > first.baseline + 1 && run.baseline < first.baseline + 24,
  );
  assert.ok(nextLine && nextLine.x > marker.x + 8, 'wrapped choice must align after its marker');
});

test('an explicit mock profile keeps short choices on the same row for a school exam', async () => {
  const exam = schoolExam();
  exam.questions[0].choices = ['CHOICEA', 'CHOICEB', 'CHOICEC', 'CHOICED', 'CHOICEE'];
  const profile = defaultLayoutProfile({ ...exam.settings, columns: 2 }, 'mock');
  const document = await readTextPdf(await renderExamPdf(exam, 'student', profile));

  const first = position(document, 'CHOICEA');
  const second = position(document, 'CHOICEB');
  assert.equal(second.page, first.page);
  assert.ok(Math.abs(second.baseline - first.baseline) < 0.5);
});

test('an annotated school passage is printed once before its questions', async () => {
  const exam = schoolExam(['(A) SOURCEOPEN. ' + reading]);
  const writing = exam.questions.find((question) => question.choices.length === 0)!;
  writing.segments = [{ text: 'LOCALRESPONSE remains in its own question.' }];
  const document = await readTextPdf(await renderExamPdf(exam, 'student'));

  const marked = position(document, '(A)');
  const source = position(document, 'SOURCEOPEN');
  assert.equal(marked.page, source.page);
  assert.ok(Math.abs(marked.baseline - source.baseline) < 0.5);
  const runs = document.pages.flatMap((page) => page.runs);
  assert.equal(runs.filter((run) => run.text.includes('SOURCEOPEN')).length, 1);
  const firstStem = position(document, '윗글에 나온');
  assert.ok(
    source.page < firstStem.page ||
      (source.page === firstStem.page && source.baseline < firstStem.baseline),
  );
  assert.ok(position(document, 'LOCALRESPONSE'));
});
