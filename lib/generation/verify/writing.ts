import { englishWords } from '../../difficulty/metrics.ts';
import type { Verdict } from './verdict.ts';
export function writingWordCountVerdict(stem: string, answer: string): Verdict {
  const range = stem.match(/(\d+)\s*(?:~|–|-|에서)\s*(\d+)\s*(?:단어|words?)/i);
  const minimum = stem.match(/(\d+)\s*(?:단어|words?)\s*(?:이상|or more)/i);
  const maximum = stem.match(/(\d+)\s*(?:단어|words?)\s*(?:이하|or fewer)/i);
  const exact = stem.match(/(\d+)\s*(?:단어|words?)\s*(?:로|exactly)/i);
  const count = englishWords(answer).length;
  if (range) return count >= Number(range[1]) && count <= Number(range[2]) ? 'pass' : 'fail';
  if (minimum) return count >= Number(minimum[1]) ? 'pass' : 'fail';
  if (maximum) return count <= Number(maximum[1]) ? 'pass' : 'fail';
  if (exact) return count === Number(exact[1]) ? 'pass' : 'fail';
  return 'review';
}
