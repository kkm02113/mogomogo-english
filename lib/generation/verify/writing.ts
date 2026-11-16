import { englishWords } from '../../difficulty/metrics.ts';
import type { Verdict } from './verdict.ts';
export function writingWordCountVerdict(stem: string, answer: string): Verdict {
  const rangePattern = /(\d+)\s*(?:~|–|-|에서)\s*(\d+)\s*(?:단어|words?)/gi;
  const ranges = [...stem.matchAll(rangePattern)];
  const rest = stem.replace(rangePattern, '');
  const minimums = [...rest.matchAll(/(\d+)\s*(?:단어|words?)\s*(?:이상|or more)/gi)];
  const maximums = [...rest.matchAll(/(\d+)\s*(?:단어|words?)\s*(?:이하|or fewer)/gi)];
  const exacts = [...rest.matchAll(/(\d+)\s*(?:단어|words?)\s*(?:로|exactly)/gi)];
  if (!ranges.length && !minimums.length && !maximums.length && !exacts.length) return 'review';
  const lower = Math.max(
    0,
    ...ranges.map((m) => Number(m[1])),
    ...minimums.map((m) => Number(m[1])),
    ...exacts.map((m) => Number(m[1])),
  );
  const upper = Math.min(
    Infinity,
    ...ranges.map((m) => Number(m[2])),
    ...maximums.map((m) => Number(m[1])),
    ...exacts.map((m) => Number(m[1])),
  );
  if (lower > upper) return 'review';
  const count = englishWords(answer).length;
  return count >= lower && count <= upper ? 'pass' : 'fail';
}
