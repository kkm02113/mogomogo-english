import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DOMMatrix, ImageData, Path2D } from '@napi-rs/canvas';
import { defaultExamSettings, type ExamV2 } from '../lib/domain/exam-v2.ts';
import { parseLegacySegments } from '../lib/domain/legacy-segments.ts';
import { readTextPdf, type TextPdfDocument } from '../lib/format-import/text-pdf.ts';
import { defaultExamLayoutProfile, defaultLayoutProfile } from '../lib/render/defaults.ts';
import { prepareRenderDocument } from '../lib/render/document.ts';
import { schoolPassageRuns } from '../lib/render/school-passage.ts';
import { renderExamPdf } from '../lib/render/server.ts';
import { schoolAssessmentModel, schoolPhotoModel } from '../lib/school/assessment-kind.ts';
import { createSchoolAssessmentExam } from '../lib/school/assessment.ts';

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

function schoolExam(sources = [reading], model: string = schoolPhotoModel): ExamV2 {
  const passages = sources.map((text, index) => ({
    id: `passage-${index}`,
    segments: parseLegacySegments(text),
  }));
  const groups: ExamV2['groups'] = [];
  const questions = passages.flatMap(({ id, segments }): ExamV2['questions'] => {
    const base = {
      typeId: 'legacy' as const,
      passageId: id,
      points: 2 as const,
      explanation: '합성 지문을 읽고 확인합니다.',
      evidence: [{ quote: segments[0].text.split('.')[0] }],
      reviewed: true,
    };
    const questionIds = [`${id}-choice`, `${id}-writing`];
    groups.push({
      id: `${id}-group`,
      passageId: id,
      questionIds,
      instruction: '다음 글을 읽고 물음에 답하시오.',
    });
    return [
      {
        ...base,
        id: questionIds[0],
        legacyType: 'content',
        stem: '가장 적절한 주제를 고르시오.',
        choices: [
          'Comparing results',
          'Saving time',
          'Starting early',
          'Avoiding risk',
          'Ordering samples',
        ],
        answer: '1',
      },
      {
        ...base,
        id: questionIds[1],
        legacyType: 'writing',
        stem: '본문 내용을 바탕으로 답하시오.',
        choices: [],
        answer: 'soil temperatures',
      },
    ];
  });
  const createdAt = new Date().toISOString();
  return {
    schemaVersion: 2,
    id: crypto.randomUUID(),
    title: '합성 내신 시험지',
    settings: { ...defaultExamSettings, columns: 1, startNumber: 1 },
    passages,
    groups,
    questions,
    difficulty: '보통',
    createdAt,
    sample: false,
    generation: { model, generatedAt: createdAt, references: [] },
  };
}

test('an imported layout retains its own rendering settings for a school exam', () => {
  const exam = schoolExam();
  const profile = defaultExamLayoutProfile(exam);
  assert.equal(profile.family, 'worksheet');
  assert.equal(prepareRenderDocument(exam, 'student', profile).school, true);
  profile.source.pages = 1;
  assert.equal(prepareRenderDocument(exam, 'student', profile).school, undefined);
});

test('school groups keep formatted source even when every question has a local body', async () => {
  for (const model of [schoolPhotoModel, schoolAssessmentModel]) {
    const exam = schoolExam([reading], model);
    exam.passages[0].segments = [
      { text: 'SHAREDCONTEXT ' },
      {
        text: 'MARKEDWORD',
        style: 'underline',
        mark: { kind: 'letter', index: 1, letterCase: 'upper' },
      },
      { text: ' closes this shared context.' },
    ];
    for (const question of exam.questions)
      question.segments = [{ text: 'Local question material.' }];
    const profile = defaultExamLayoutProfile(exam);
    for (const sourcePages of [0, 1]) {
      profile.source.pages = sourcePages;
      const doc = prepareRenderDocument(exam, 'student', profile);
      const source = doc.blocks[0].paragraphs[1];
      assert.equal(source.role, 'body');
      assert.deepEqual(source.runs.slice(0, 3), [
        { text: 'SHAREDCONTEXT ' },
        { text: '(A)' },
        { text: 'MARKEDWORD', underline: true },
      ]);
      const pdf = await readTextPdf(await renderExamPdf(exam, 'student', profile));
      const text = pdf.pages.flatMap(({ lines }) => lines.map((line) => line.text)).join(' ');
      assert.equal(text.match(/SHAREDCONTEXT/g)?.length, 1);
      assert.equal(text.match(/Local question material/g)?.length, 2);
    }
  }
});

function position(document: TextPdfDocument, marker: string) {
  for (const page of document.pages) {
    const run = page.runs.find((item) => item.text.includes(marker));
    if (run) return { ...run, page: page.number };
  }
  assert.fail('Missing PDF text marker ' + marker);
}

test('student school worksheets separate response types and conditions from the teacher rubric', async () => {
  const exam = createSchoolAssessmentExam({
    version: 1,
    title: '합성 내신 시험지',
    passages: [
      {
        label: '지문 1',
        text: reading,
        questions: [
          {
            type: 'short',
            stem: 'SHORTPROMPT 본문에서 측정한 항목을 영어로 쓰시오.',
            answer: 'soil temperatures',
            explanation: '첫 문장이 관찰한 항목을 설명합니다.',
            evidence: ['Garden volunteers compared soil temperatures across several locations'],
            rubric: [{ points: 2, criterion: 'SHORTRUBRIC 핵심 표현을 정확히 씀' }],
          },
          {
            type: 'written',
            stem: 'WRITTENPROMPT 학생들이 관찰을 반복한 목적을 설명하시오.',
            answer:
              'The students wanted to check whether their findings stayed consistent under different conditions.',
            explanation: '마지막 문장이 반복 관찰의 목적을 설명합니다.',
            evidence: ['verify that their findings remained consistent'],
            wordRange: { min: 12, max: 20 },
            requiredWords: ['check', 'consistent'],
            rubric: [
              { points: 2, criterion: 'WRITTENRUBRIC 관찰 목적을 설명함' },
              { points: 1, criterion: '필수 단어와 단어 수 조건을 충족함' },
            ],
          },
        ],
      },
    ],
  });
  for (const question of exam.questions) question.reviewed = true;
  const profile = defaultExamLayoutProfile(exam);
  assert.equal(profile.family, 'worksheet');
  const document = prepareRenderDocument(exam, 'student', profile);
  assert.equal(document.school, true);
  assert.deepEqual(document.answers, []);

  const student = await readTextPdf(await renderExamPdf(exam, 'student'));
  const studentText = student.pages
    .flatMap((page) => page.lines.map((line) => line.text))
    .join('\n');
  assert.match(studentText, /단답형/);
  assert.match(studentText, /서술형/);
  assert.equal(studentText.match(/Garden volunteers compared/g)?.length, 1);
  assert.doesNotMatch(
    studentText,
    /채점 기준|SHORTRUBRIC|WRITTENRUBRIC|findings stayed consistent/,
  );
  const shortCondition = position(student, '2단어');
  const shortStem = position(student, 'SHORTPROMPT');
  const writtenStem = position(student, 'WRITTENPROMPT');
  const writtenCondition = position(student, '필수 단어');
  assert.equal(student.pages.length, 1);
  assert.ok(shortCondition.baseline > shortStem.baseline);
  assert.ok(writtenCondition.baseline > position(student, '12~20').baseline);
  const answerLabels = student.pages[0].runs.filter((run) => run.text.trim() === '답안');
  assert.equal(answerLabels.length, 2);
  const responseLines = student.pages[0].segments.filter(
    (line) => Math.abs(line.y1 - line.y2) < 0.1 && Math.abs(line.x2 - line.x1) > 50,
  );
  assert.equal(
    responseLines.filter(
      (line) => line.y1 > answerLabels[0].baseline && line.y1 < writtenStem.baseline,
    ).length,
    1,
  );
  assert.equal(responseLines.filter((line) => line.y1 > answerLabels[1].baseline).length, 2);

  const teacher = await readTextPdf(await renderExamPdf(exam, 'teacher'));
  const teacherText = teacher.pages
    .flatMap((page) => page.lines.map((line) => line.text))
    .join('\n');
  assert.match(teacherText, /채점 기준/);
  assert.match(teacherText, /SHORTRUBRIC/);
  assert.match(teacherText, /WRITTENRUBRIC/);
  assert.match(teacherText, /findings stayed consistent/);

  profile.source.pages = 1;
  const imported = prepareRenderDocument(exam, 'student', profile);
  assert.equal(imported.school, undefined);
  assert.match(
    imported.blocks
      .flatMap((block) => block.paragraphs.flatMap(({ runs }) => runs.map(({ text }) => text)))
      .join(' '),
    /연속된 영어 2단어/,
  );
});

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
  const firstStem = position(document, '가장 적절한 주제를');
  assert.ok(
    source.page < firstStem.page ||
      (source.page === firstStem.page && source.baseline < firstStem.baseline),
  );
  assert.ok(position(document, 'LOCALRESPONSE'));
});
