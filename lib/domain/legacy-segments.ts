import type { Segment } from './annotations.ts';

/** Preserve legacy display bytes while moving marker syntax out of text fields. */
export function parseLegacySegments(text: string): Segment[] {
  const matches = [...text.matchAll(/[①②③④⑤]|\([A-Ea-e]\)/g)];
  if (!matches.length) return [{ text }];
  const result: Segment[] = [];
  if (matches[0].index! > 0) result.push({ text: text.slice(0, matches[0].index) });
  for (const [index, match] of matches.entries()) {
    const value = match[0];
    const body = text.slice(match.index! + value.length, matches[index + 1]?.index);
    const circle = '①②③④⑤'.indexOf(value);
    if (circle >= 0) result.push({ text: body, mark: { kind: 'circled', index: circle + 1 } });
    else
      result.push({
        text: body,
        mark: {
          kind: 'letter',
          index: 'abcde'.indexOf(value[1].toLowerCase()) + 1,
          letterCase: value[1] === value[1].toUpperCase() ? 'upper' : 'lower',
        },
      });
  }
  return result;
}

export function renderSegments(
  segments: readonly Segment[],
  letterCase?: 'upper' | 'lower',
): string {
  return segments
    .map((segment) => {
      const mark = segment.mark;
      let prefix = '';
      if (mark?.kind === 'circled') prefix = '①②③④⑤'[mark.index - 1];
      if (mark?.kind === 'slot') prefix = `( ${'①②③④⑤'[mark.index - 1]} )`;
      if (mark?.kind === 'letter')
        prefix = `(${(mark.letterCase || letterCase) === 'upper' ? 'ABCDE'[mark.index - 1] : 'abcde'[mark.index - 1]})`;
      return prefix + (segment.style === 'blank' ? '________' : segment.text);
    })
    .join('');
}
