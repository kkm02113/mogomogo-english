import type { RenderRun } from './types.ts';

const sentences = new Intl.Segmenter('en', { granularity: 'sentence' });

export function schoolPassageRuns(source: string): RenderRun[] {
  const text = source.replace(/\r\n?/g, '\n');
  if (text.includes('\n')) {
    return text
      .split(/(\n(?:[ \t]*\n)*)/)
      .filter(Boolean)
      .map((part) => {
        if (!part.startsWith('\n')) return { text: part };
        return { text: '', break: part === '\n' ? 'line' : 'paragraph' };
      });
  }

  const runs: RenderRun[] = [];
  let paragraphStart = 0;
  for (const { index, segment } of sentences.segment(text)) {
    const end = index + segment.length;
    if (end - paragraphStart < 320 || text.length - end < 150) continue;
    runs.push(
      { text: text.slice(paragraphStart, end).trimEnd() },
      { text: '', break: 'paragraph' },
    );
    paragraphStart = end;
  }
  runs.push({ text: text.slice(paragraphStart) });
  return runs;
}
