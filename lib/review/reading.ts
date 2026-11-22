import type { Question } from '../exam.ts';
import type { Segment } from '../domain/annotations.ts';
import { effectiveSegments, questionEvidenceText } from '../domain/question-body.ts';
import { displayPassage } from '../domain/question-view.ts';
import { segmentRuns } from '../render/segments.ts';
import type { RenderRun } from '../render/types.ts';
import { highlightEvidence } from './model.ts';
import { visualDataRows } from '../question-types/visual-data.ts';

export type ReadingRun = RenderRun & { marked?: boolean };
export type ReadingBlock = { runs: ReadingRun[] };
export type VisualReading = {
  title: ReadingRun[];
  rows: { label: ReadingRun[]; value: ReadingRun[] }[];
};

export function readingView(question: Question): {
  blocks: ReadingBlock[];
  visual?: VisualReading;
  found: boolean;
} {
  const source = question.sourceV2;
  if (
    !source ||
    source.question.typeId === 'legacy' ||
    question.passage !== displayPassage(source.question, source.passage)
  ) {
    const runs = highlightEvidence(question.passage, question.evidence);
    return { blocks: [{ runs }], found: runs.some((run) => run.marked) };
  }
  const original = source.question;
  const text = questionEvidenceText(original, source.passage);
  const evidence: { quote: string; start?: number; end?: number }[] =
    question.evidence === original.evidence.map((item) => item.quote).join('\n')
      ? original.evidence
      : question.evidence.split(/\n+/).map((quote) => ({ quote: quote.trim() }));
  const ranges = evidence.flatMap((item) => {
    if (!item.quote) return [];
    const start = item.start !== undefined ? item.start : text.indexOf(item.quote);
    const end = item.end !== undefined ? item.end : start + item.quote.length;
    return start >= 0 && text.slice(start, end) === item.quote ? [{ start, end }] : [];
  });
  function markedRun(run: RenderRun, offset?: number): ReadingRun[] {
    if (offset === undefined || !run.text.length) return [run];
    const cuts = [
      ...new Set([
        0,
        run.text.length,
        ...ranges.flatMap((range) => [
          Math.max(0, Math.min(run.text.length, range.start - offset)),
          Math.max(0, Math.min(run.text.length, range.end - offset)),
        ]),
      ]),
    ].sort((a, b) => a - b);
    return cuts.slice(0, -1).map((start, i) => ({
      ...run,
      text: run.text.slice(start, cuts[i + 1]),
      marked: ranges.some(
        (range) => offset + start < range.end && offset + cuts[i + 1] > range.start,
      ),
    }));
  }
  if (
    original.typeId === 'chart' ||
    original.typeId === 'notice_mismatch' ||
    original.typeId === 'notice_match'
  ) {
    const { title, rows } = visualDataRows(original.data);
    let start = title.length + 1;
    const visual = {
      title: markedRun({ text: title }, 0),
      rows: rows.map(({ label, value }) => {
        const valueStart = start + label.length + 2;
        const row = {
          label: markedRun({ text: label }, start),
          value: markedRun({ text: value }, valueStart),
        };
        start = valueStart + value.length + 1;
        return row;
      }),
    };
    const runs = [...visual.title, ...visual.rows.flatMap((row) => [...row.label, ...row.value])];
    return { blocks: [], visual, found: runs.some((run) => run.marked) };
  }
  function segmentsRuns(segments: Segment[], offset?: number, letterCase?: 'upper'): ReadingRun[] {
    let cursor = offset;
    return segments.flatMap((segment) => {
      const runs = segmentRuns([segment], letterCase);
      const result = [...runs.slice(0, -1), ...markedRun(runs.at(-1)!, cursor)];
      if (cursor !== undefined) cursor += segment.text.length;
      return result;
    });
  }
  const blocks: ReadingBlock[] = [];
  const ordered = original.typeId === 'order' || original.typeId === 'long_order';
  let offset = 0;
  if (original.given !== undefined) {
    blocks.push({ runs: markedRun({ text: original.given }, 0) });
    offset = original.given.length + 2;
  }
  if (!ordered)
    blocks.push({
      runs: segmentsRuns(
        effectiveSegments(original, source.passage),
        original.typeId === 'insertion' ? offset : 0,
      ),
    });
  for (const part of original.parts || []) {
    blocks.push({ runs: [{ text: `(${part.label}) ` }, ...segmentsRuns(part.segments, offset)] });
    offset += part.segments.reduce((sum, segment) => sum + segment.text.length, 0) + 2;
  }
  if (original.typeId === 'summary' && original.data)
    blocks.push({ runs: segmentsRuns(original.data.summary, undefined, 'upper') });
  return { blocks, found: blocks.some((block) => block.runs.some((run) => run.marked)) };
}
