import type { TextPdfDocument } from '../format-import/text-pdf.ts';

/** Read only the dense, numeric answer table on the first page, never prose explanations. */
export function parseAnswerKey(document: TextPdfDocument): Map<number, number> {
  const result = new Map<number, number>();
  const conflicts = new Set<number>();
  const page = document.pages[0];
  if (!page || page.rotation !== 0 || page.hasNonHorizontalText) return result;
  const stem = page.lines.filter((line) => /^\s*1\.(?:\s|$)/.test(line.text));
  const end = Math.min(page.height * 0.6, ...stem.map((line) => line.y));
  const add = (number: number, answer: number) => {
    if (number < 1 || number > 45 || conflicts.has(number)) return;
    if (result.has(number) && result.get(number) !== answer) {
      result.delete(number);
      conflicts.add(number);
    } else result.set(number, answer);
  };
  for (const line of page.lines.filter((line) => line.y < end)) {
    // A third column may be grouped onto the same baseline. Only consume the
    // uninterrupted numeric grid prefix, never examples embedded in prose.
    const grid = line.text.match(/^\s*(?:\d{1,2}\s*[①②③④⑤]\s*){2,}/)?.[0] || '';
    const pairs = [...grid.matchAll(/(?<!\d)(\d{1,2})\s*([①②③④⑤])/g)];
    if (pairs.length >= 2)
      for (const pair of pairs) add(Number(pair[1]), '①②③④⑤'.indexOf(pair[2]) + 1);
  }
  const numbers = page.runs.filter((run) => run.y < end && /^\d{1,2}$/.test(run.text));
  const marks = page.runs.filter((run) => run.y < end && /^[①②③④⑤]$/.test(run.text));
  for (const number of numbers) {
    const candidates = marks.filter(
      (mark) =>
        Math.abs(mark.x + mark.width / 2 - number.x - number.width / 2) < 8 &&
        mark.baseline > number.baseline &&
        mark.baseline - number.baseline < 32,
    );
    if (candidates.length === 1) add(Number(number.text), '①②③④⑤'.indexOf(candidates[0].text) + 1);
  }
  return new Map([...result].sort((a, b) => a[0] - b[0]));
}
