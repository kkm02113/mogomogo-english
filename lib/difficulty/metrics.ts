import { difficultyMetricsSchema, type DifficultyMetrics } from '../calibration/schema.ts';
import { round } from '../calibration/statistics.ts';

export type DifficultyInput = {
  passage: string;
  choices?: readonly string[];
  answer?: number;
  glossCount?: number;
  basicVocabulary?: ReadonlySet<string>;
};

const clauseMarkers = new Set([
  'and',
  'but',
  'or',
  'so',
  'yet',
  'because',
  'although',
  'though',
  'if',
  'unless',
  'when',
  'while',
  'since',
  'until',
  'before',
  'after',
  'where',
  'that',
  'which',
  'who',
  'whom',
  'whose',
  'whether',
  'what',
  'why',
  'as',
  'once',
]);

export function englishWords(text: string): string[] {
  return (text.match(/[A-Za-z]+(?:['’][A-Za-z]+)*/g) || []).map((word) =>
    word.toLowerCase().replaceAll('’', "'"),
  );
}

function sentenceCount(text: string, words: number): number {
  if (!words) return 0;
  const normalized = text
    .replace(/\b(?:Mr|Mrs|Ms|Dr|Prof|Sr|Jr|St|vs|etc)\./gi, (match) => match.slice(0, -1))
    .replace(/\b(?:[A-Za-z]\.){2,}/g, (match) => match.replaceAll('.', ''));
  return normalized.split(/[.!?]+(?:["'”’)]*)?(?=\s|$)/).filter((part) => /[A-Za-z]/.test(part))
    .length;
}

function choiceFormat(text: string): number {
  if (/[→↔]/.test(text)) return 1;
  if (/\([A-D]\)\s*[-–]\s*\([A-D]\)/.test(text)) return 2;
  if (/\(A\).+\(B\)/.test(text)) return 3;
  return 0;
}

export function measureDifficulty(input: DifficultyInput): DifficultyMetrics {
  const choices = input.choices || [];
  const glossCount = input.glossCount ?? 0;
  if (!Number.isInteger(glossCount) || glossCount < 0) throw new RangeError('INVALID_GLOSS_COUNT');
  if (
    input.answer !== undefined &&
    (!Number.isInteger(input.answer) || input.answer < 1 || input.answer > choices.length)
  ) {
    throw new RangeError('INVALID_ANSWER_INDEX');
  }
  const words = englishWords(input.passage);
  const sentences = sentenceCount(input.passage, words.length);
  const lengths = choices.map((choice) => (choice.match(/\p{L}+(?:['’]\p{L}+)*/gu) || []).length);
  const mean = lengths.length
    ? lengths.reduce((sum, length) => sum + length, 0) / lengths.length
    : null;
  const correct = input.answer === undefined ? null : input.answer - 1;
  const formats = choices.map(choiceFormat);
  return difficultyMetricsSchema.parse({
    wordCount: words.length,
    sentenceCount: sentences,
    meanSentenceLength: sentences ? round(words.length / sentences) : 0,
    outsideBasicVocabularyRatio:
      input.basicVocabulary && words.length
        ? round(words.filter((word) => !input.basicVocabulary!.has(word)).length / words.length)
        : null,
    glossCount,
    clauseMarkerCount: words.filter((word) => clauseMarkers.has(word)).length,
    choiceLengthMean: mean === null ? null : round(mean),
    choiceLengthStdDev:
      mean === null
        ? null
        : round(
            Math.sqrt(
              lengths.reduce((sum, length) => sum + (length - mean) ** 2, 0) / lengths.length,
            ),
          ),
    choiceLengthRange: lengths.length ? Math.max(...lengths) - Math.min(...lengths) : null,
    answerUniqueLongest:
      correct === null || lengths.length < 2
        ? null
        : Number(lengths.every((length, index) => index === correct || lengths[correct] > length)),
    answerUniqueFormat:
      correct === null || formats.length < 2
        ? null
        : Number(
            formats.every((format, index) => index === correct || format !== formats[correct]),
          ),
  });
}
