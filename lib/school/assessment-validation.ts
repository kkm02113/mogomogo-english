import type { Segment } from '../domain/annotations.ts';
import type { SchoolWritingConstraints } from '../domain/assessment.ts';
import { renderSegments } from '../domain/legacy-segments.ts';
import { latinWordPattern } from './photo-ocr.ts';

const sentences = new Intl.Segmenter('en', { granularity: 'sentence' });
export const assessmentWords = (text: string): string[] =>
  text.toLowerCase().match(latinWordPattern) ?? [];

function normalizedPhrase(text: string) {
  return text.normalize('NFC').toLowerCase().replaceAll('’', "'").replace(/\s+/g, ' ').trim();
}

export function shortAssessmentAnswerError(answer: string, evidence: string[], wordCount?: number) {
  const count = assessmentWords(answer).length;
  if (
    !/^[\p{Script=Latin}\p{M}\s'’\-.,;:!?]+$/u.test(answer) ||
    count < 1 ||
    count > 5 ||
    (wordCount !== undefined && count !== wordCount)
  )
    return '단답형 답은 조건에 맞는 영어 어구 1~5단어여야 합니다.';

  const phrase = normalizedPhrase(answer).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const wordCharacter = '[\\p{L}\\p{M}\\p{N}]';
  const connector = "['-]";
  const pattern = new RegExp(
    `(?<!${wordCharacter})(?<!${wordCharacter}${connector})${phrase}(?!${wordCharacter}|${connector}${wordCharacter})`,
    'u',
  );
  if (!evidence.some((quote) => pattern.test(normalizedPhrase(quote))))
    return '단답형 답은 근거에 연속해서 나오는 영어 어구 1~5단어여야 합니다.';
}

export function writtenAssessmentAnswerError(
  text: string,
  { wordRange, requiredWords }: SchoolWritingConstraints,
) {
  const answer = assessmentWords(text);
  if (
    !/^[\p{Script=Latin}\p{M}\p{P}\p{N}\p{S}\p{Zs}]+$/u.test(text) ||
    answer.length < wordRange.min ||
    answer.length > wordRange.max ||
    [...sentences.segment(text)].length !== 1
  )
    return '서술형 예시 답안은 제시한 단어 수 범위의 영어 한 문장이어야 합니다.';
  const required = requiredWords.map((word) => word.toLowerCase());
  if (new Set(required).size !== required.length || required.some((word) => !answer.includes(word)))
    return '서술형 예시 답안에 중복 없이 지정한 필수 단어가 모두 들어 있어야 합니다.';
}

export function groundAssessmentEvidence(segments: Segment[], quotes: string[]) {
  const source = renderSegments(segments);
  const hasMarkup = segments.some(({ mark, style }) => mark || style);
  const grounded: { quote: string; start?: number; end?: number }[] = [];
  for (const quote of quotes) {
    const start = source.indexOf(quote);
    if (start < 0) return;
    // Standard evidence offsets count only unmarked text.
    grounded.push(hasMarkup ? { quote } : { quote, start, end: start + quote.length });
  }
  return grounded;
}
