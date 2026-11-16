import type { Verdict } from './verdict.ts';
export type BracketVote = {
  kind: 'brackets';
  spans: [number, number][] | null;
  sentenceIntact: boolean;
};
const tokenize = (text: string) =>
  text.toLowerCase().match(/[\p{L}\p{N}]+(?:['’][\p{L}\p{N}]+)*|[^\s\p{L}\p{N}]/gu) ?? [];
export function normalizeBrackets(text: string, source: string): BracketVote {
  const tokens = tokenize(text);
  const words: string[] = [];
  const spans: [number, number][] = [];
  const stack: { open: string; start: number }[] = [];
  let valid = true;
  const pairs: Record<string, string> = { ')': '(', ']': '[', '}': '{' };
  for (const token of tokens) {
    if (['(', '[', '{'].includes(token)) stack.push({ open: token, start: words.length });
    else if (token in pairs) {
      const open = stack.pop();
      if (!open || open.open !== pairs[token] || open.start === words.length) valid = false;
      else spans.push([open.start, words.length]);
    } else words.push(token);
  }
  if (stack.length) valid = false;
  spans.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  return {
    kind: 'brackets',
    spans: valid && spans.length ? spans : null,
    sentenceIntact:
      JSON.stringify(words) ===
      JSON.stringify(tokenize(source).filter((t) => !'()[]{}'.includes(t))),
  };
}
export function bracketVerdict(key: BracketVote, votes: readonly BracketVote[]): Verdict {
  if (!key.sentenceIntact || !key.spans || votes.length !== 3) return 'review';
  return votes.every(
    (v) => v.sentenceIntact && v.spans && JSON.stringify(v.spans) === JSON.stringify(key.spans),
  )
    ? 'pass'
    : 'review';
}
