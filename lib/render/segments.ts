import type { Segment } from '../domain/annotations.ts';
import type { RenderRun } from './types.ts';

export function segmentRuns(
  segments: readonly Segment[],
  letterCase?: 'upper' | 'lower',
): RenderRun[] {
  return segments.flatMap((segment): RenderRun[] => {
    const mark = segment.mark;
    let prefix = '';
    if (mark?.kind === 'circled') prefix = '①②③④⑤'[mark.index - 1];
    if (mark?.kind === 'slot') prefix = `( ${'①②③④⑤'[mark.index - 1]} )`;
    if (mark?.kind === 'letter')
      prefix = `(${(mark.letterCase || letterCase) === 'upper' ? 'ABCDE'[mark.index - 1] : 'abcde'[mark.index - 1]})`;
    const run: RenderRun =
      segment.style === 'blank'
        ? { text: '', blank: true }
        : { text: segment.text, ...(segment.style === 'underline' ? { underline: true } : {}) };
    return [...(prefix ? [{ text: prefix }] : []), run];
  });
}

export function samePlainBody(left: readonly Segment[], right: readonly Segment[]): boolean {
  return (
    left.every((s) => !s.mark && !s.style) &&
    right.every((s) => !s.mark && !s.style) &&
    left.map((s) => s.text).join('') === right.map((s) => s.text).join('')
  );
}
