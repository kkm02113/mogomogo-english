import { deepEqual, equal, match, ok, rejects, throws } from 'node:assert/strict';
import { test } from 'node:test';
import { canExportV2, examV2Schema } from '../lib/domain/exam-v2.ts';
import { effectiveSegments } from '../lib/domain/question-body.ts';
import { defaultLayoutProfile } from '../lib/render/defaults.ts';
import { prepareRenderDocument } from '../lib/render/document.ts';
import { generateSchoolExam } from '../lib/school/photo-questions.ts';
import {
  extractPhotoPassages,
  readOcrBoxes,
  recognizePhoto,
  type Rotation,
} from '../lib/school/photo-ocr.ts';

const wetland =
  'Researchers calibrated sensors beside the wetland during winter. The devices recorded vibrations beneath the surface every morning. Students compared the readings with the temperature records. Stable readings helped the team identify quieter nesting areas.';
const library =
  'Students built a catalogue for the community library. Each volunteer documented book repairs in a shared notebook. The updated catalogue helped visitors locate books easily.';

test('recognition retries sideways and upside-down pages and retains the strongest readable result', async () => {
  for (const upright of [90, 180, 270] as const) {
    const tried: Rotation[] = [];
    const result = await recognizePhoto(
      0,
      async (rotation) => {
        tried.push(rotation);
        return rotation === upright
          ? { text: wetland, confidence: 92 }
          : { text: 'l il ll', confidence: 19 };
      },
      new AbortController().signal,
    );
    equal(result.rotation, upright);
    deepEqual(result.passages, [wetland]);
    equal(tried[0], 0);
  }
});

test('English prose is separated from Korean explanations, headings and original choices', () => {
  deepEqual(
    extractPhotoPassages({
      text: [
        '5. 다음 글을 읽고 답하시오.',
        wetland.split('. ').join('.\n'),
        '② A small library',
        '해석 본문에 대한 설명입니다.',
        library,
      ].join('\n\n'),
      confidence: 88,
    }),
    [wetland, library],
  );
});

test('an aborted scan discards late OCR output', async () => {
  const operation = new AbortController();
  await rejects(
    recognizePhoto(
      0,
      async () => {
        operation.abort();
        return { text: wetland, confidence: 99 };
      },
      operation.signal,
    ),
    { name: 'AbortError' },
  );
});

test('parallel English and Korean columns are ordered separately before filtering', () => {
  const box = (rawValue: string, x: number, y: number, width: number) => ({
    rawValue,
    boundingBox: { x, y, width, height: 20 },
  });
  const text = readOcrBoxes([
    box('5. 다음 글을 읽고 물음에 답하세요.', 25, 10, 850),
    box('해석과 단어 연습을 함께 정리하세요.', 520, 52, 350),
    box('Researchers calibrated sensors beside the wetland\n\n', 25, 50, 410),
    box('영어 지문의 주요 정보를 찾아보세요.', 520, 83, 350),
    box('during winter. The devices recorded vibrations', 25, 81, 408),
    box('beneath the surface every morning.', 25, 112, 350),
  ]);
  deepEqual(extractPhotoPassages({ text, confidence: 90 }), [
    'Researchers calibrated sensors beside the wetland during winter. The devices recorded vibrations beneath the surface every morning.',
  ]);
  equal(
    readOcrBoxes([{ rawValue: wetland, boundingBox: { x: 20, y: 50, width: 20, height: 440 } }]),
    '',
  );
});

test('confirmed sources create grounded, unreviewed choice and written questions', () => {
  const edited = wetland.replace('wetland', 'observatory');
  const exam = generateSchoolExam([
    { id: 'checked', text: edited, confirmed: true },
    { id: 'pending', text: library, confirmed: false },
  ]);
  ok(examV2Schema.safeParse(exam).success);
  equal(exam.passages.length, 1);
  equal(exam.passages[0].segments[0].text, edited);
  equal(exam.questions.length, 4);
  for (const q of exam.questions) {
    equal(q.passageId, 'checked');
    const answer = q.choices.length ? q.choices[Number(q.answer) - 1] : String(q.answer);
    ok(edited.includes(answer));
    const blanks = effectiveSegments(q, exam.passages[0]).filter(
      (segment) => segment.style === 'blank',
    );
    equal(blanks.length, q.choices.length ? 0 : 1);
    if (q.choices.length) {
      equal(new Set(q.choices).size, 5);
      equal(q.choices.filter((choice) => edited.includes(choice)).length, 1);
    }
  }
  equal(exam.groups.length, 1);
  deepEqual(
    exam.groups[0].questionIds,
    exam.questions.map(({ id }) => id),
  );
  const written = exam.questions.at(-1)!;
  equal(written.choices.length, 0);
  match(written.explanation, /채점 기준/);
  const student = prepareRenderDocument(exam, 'student', defaultLayoutProfile(exam.settings));
  const bodies = student.blocks.flatMap(({ paragraphs }) =>
    paragraphs.filter(({ role }) => role === 'body'),
  );
  equal(bodies.filter(({ runs }) => runs.map(({ text }) => text).join('') === edited).length, 1);
  equal(bodies.filter(({ runs }) => runs.some(({ blank }) => blank)).length, 1);
  equal(student.answers.length, 0);
  equal(canExportV2(exam), false);
  throws(() => generateSchoolExam([{ id: 'unconfirmed', text: library, confirmed: false }]));
});

test('a missing final period still allows a valid exercise', () => {
  const text = library.slice(0, -1);
  ok(examV2Schema.safeParse(generateSchoolExam([{ id: 'draft', text, confirmed: true }])).success);
});
