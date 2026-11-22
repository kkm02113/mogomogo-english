import { z } from 'zod';
import { defaultExamSettings, examV2Schema, type ExamV2 } from '../domain/exam-v2.ts';
import { parseLegacySegments } from '../domain/legacy-segments.ts';
import type { QuestionV2 } from '../question-types/index.ts';
import { latinWordPattern, maxPassageChars, maxPhotoPassages } from './photo-ocr.ts';

export const schoolPhotoModel = 'rules/school-photo';
const sentenceReader = new Intl.Segmenter('en', { granularity: 'sentence' });
const draftSchema = z
  .object({
    id: z.string().min(1).max(100),
    text: z.string().trim().min(1).max(maxPassageChars),
    confirmed: z.literal(true),
  })
  .strip();

export type SchoolPassage = { id: string; text: string; confirmed: boolean };

function wordsIn(text: string) {
  return [...text.matchAll(latinWordPattern)].map((match) => ({
    text: match[0],
    start: match.index,
    end: match.index + match[0].length,
  }));
}

function questionPlan(text: string) {
  const normalized = text.normalize('NFC').replace(/\s+/g, ' ');
  const sentences = [...sentenceReader.segment(normalized)]
    .map(({ segment }) => segment.trim())
    .filter((sentence) => sentence.length <= 600 && wordsIn(sentence).length >= 5);
  const pool = new Map<string, string>();
  for (const word of wordsIn(text))
    if (word.text.length >= 4) pool.set(word.text.toLowerCase(), word.text);
  if (pool.size < 5) return null;

  let writing: { sentence: string; start: number; end: number; scrambled: string[] } | undefined;
  const choices: { sentence: string; wrong: string[] }[] = [];
  const usedTargets = new Set<string>();
  for (const sentence of sentences) {
    const words = wordsIn(sentence);
    if (!writing) {
      const options = words.slice(1, -1);
      for (let index = 0; index + 2 < options.length; index++) {
        const sequence = options.slice(index, index + 3);
        const start = sequence[0].start;
        const end = sequence[2].end;
        const order = sequence.map((word) => word.text);
        if (order.join(' ') !== sentence.slice(start, end) || new Set(order).size !== 3) continue;
        writing = { sentence, start, end, scrambled: [order[2], order[0], order[1]] };
        break;
      }
      if (writing) continue;
    }
    if (choices.length === 3) continue;
    const target = words
      .filter((word) => word.start > 0 && word.text.length >= 4)
      .sort((a, b) => b.text.length - a.text.length)
      .find((word) => !usedTargets.has(word.text.toLowerCase()));
    if (!target) continue;
    const key = target.text.toLowerCase();
    const wrong = [...pool.entries()]
      .filter(([value]) => value !== key)
      .sort(([a], [b]) => Math.abs(a.length - key.length) - Math.abs(b.length - key.length))
      .map(([, value]) => (/^[A-Z]/.test(target.text) ? value : value.toLowerCase()))
      .map((word) => sentence.slice(0, target.start) + word + sentence.slice(target.end))
      .filter((alternative) => !normalized.includes(alternative))
      .slice(0, 4);
    if (wrong.length !== 4) continue;
    usedTargets.add(key);
    choices.push({ sentence, wrong });
  }
  return writing && choices.length ? { writing, choices } : null;
}

export function schoolQuestionCount(text: string) {
  if (text.length > maxPassageChars) return 0;
  const plan = questionPlan(text);
  return plan ? plan.choices.length + 1 : 0;
}

function blankSentence(sentence: string, start: number, end: number) {
  const prefix = sentence.slice(0, start);
  const suffix = sentence.slice(end);
  return [
    ...(prefix ? parseLegacySegments(prefix) : []),
    { text: '', style: 'blank' as const },
    ...(suffix ? parseLegacySegments(suffix) : []),
  ];
}

export function generateSchoolExam(input: SchoolPassage[]): ExamV2 {
  const confirmed = z
    .array(draftSchema)
    .min(1)
    .max(maxPhotoPassages)
    .parse(input.filter((p) => p.confirmed));
  const questions: QuestionV2[] = [];
  const passages: ExamV2['passages'] = [];
  const groups: ExamV2['groups'] = [];
  const provenance = { origin: 'teacher' as const, model: schoolPhotoModel };

  for (const { id, text } of confirmed) {
    const plan = questionPlan(text);
    if (!plan)
      throw new Error('객관식과 서술형을 만들 수 있도록 지문에 온전한 영어 문장을 추가해 주세요.');
    passages.push({ id, segments: parseLegacySegments(text), provenance: { origin: 'teacher' } });
    const firstQuestion = questions.length;
    for (const { sentence, wrong } of plan.choices) {
      const answerIndex = questions.length % 5;
      const choices = [...wrong];
      choices.splice(answerIndex, 0, sentence);
      questions.push({
        id: crypto.randomUUID(),
        passageId: id,
        typeId: 'legacy',
        legacyType: 'content',
        points: 2,
        stem: '윗글에 나온 원문과 같은 문장을 고르시오.',
        choices,
        answer: String(answerIndex + 1),
        explanation: '정답 선택지는 윗글의 문장과 같습니다. 다른 선택지는 한 낱말이 바뀌었습니다.',
        evidence: [{ quote: sentence }],
        provenance,
        reviewed: false,
      });
    }
    const { sentence, start, end, scrambled } = plan.writing;
    questions.push({
      id: crypto.randomUUID(),
      passageId: id,
      typeId: 'legacy',
      legacyType: 'writing',
      points: 3,
      stem: `원문과 같도록 주어진 단어를 모두 한 번씩 배열해 빈칸을 완성하시오. (단어: ${scrambled.join(' / ')})`,
      segments: blankSentence(sentence, start, end),
      choices: [],
      answer: sentence.slice(start, end),
      explanation:
        '채점 기준\n3점: 세 단어를 원문 순서로 씀.\n1점: 세 단어를 모두 썼으나 순서가 다름.\n0점: 단어를 빠뜨리거나 다른 단어를 씀.',
      evidence: [{ quote: sentence }],
      provenance,
      reviewed: false,
    });
    groups.push({
      id: crypto.randomUUID(),
      passageId: id,
      questionIds: questions.slice(firstQuestion).map((question) => question.id),
      instruction: '다음 글을 읽고 물음에 답하시오.',
    });
  }

  const createdAt = new Date().toISOString();
  return examV2Schema.parse({
    schemaVersion: 2,
    id: crypto.randomUUID(),
    title: '고등 영어 내신 연습',
    settings: { ...defaultExamSettings, columns: 1, startNumber: 1 },
    passages,
    groups,
    questions,
    difficulty: '기본',
    createdAt,
    sample: false,
    generation: { model: schoolPhotoModel, generatedAt: createdAt, references: [] },
  });
}
