import { percentile } from '../calibration/statistics.ts';
import type { LayoutProfile } from '../render/profile.ts';
import { mm } from './geometry.ts';
import { groupTextRuns, type PdfLine, type TextPdfPage } from './text-pdf.ts';

export const importMedian = (values: number[]) => percentile(values, 50);
export const groupLabel = /^\[\s*\d{1,3}\s*(?:[~～–-]|,)\s*\d{1,3}(?:\s*,\s*\d{1,3})*\s*\]/;
export function questionLabel(line: string) {
  return /^\s*(?:(\d{1,3})([.)])|\[(\d{1,3})\])(?:\s+|$)/.exec(line);
}

const studentFields = [
  ['class', /(?:^|\s)반\s*:\s*[_＿]/],
  ['number', /(?:^|\s)번호\s*:\s*[_＿]/],
  ['name', /(?:^|\s)이름\s*:\s*[_＿]/],
] as const;

export type PageEvidence = ReturnType<typeof pageEvidence>;

function footerLabel(text: string, number: number): LayoutProfile['footer']['pageNumber'] | null {
  if (text === String(number)) return 'n';
  if (new RegExp(`^[-–]\\s*${number}\\s*[-–]$`).test(text)) return '- n -';
  const fraction = /^(\d+)\s*\/\s*(\d+)$/.exec(text);
  if (fraction && Number(fraction[1]) === number && Number(fraction[2]) >= number) return 'n/total';
  return null;
}

export function alignment(line: PdfLine, page: TextPdfPage): 'left' | 'center' | 'right' {
  const middle = line.x + line.width / 2;
  if (Math.abs(middle - page.width / 2) < page.width * 0.06) return 'center';
  return middle < page.width / 2 ? 'left' : 'right';
}

export function pageEvidence(page: TextPdfPage, singleColumn = false) {
  const rule = page.segments
    .filter(
      (s) =>
        Math.abs(s.y1 - s.y2) < 0.5 &&
        s.y1 > 0 &&
        s.y1 < page.height * 0.2 &&
        Math.abs(s.x2 - s.x1) > page.width * 0.65,
    )
    .sort((a, b) => Math.abs(b.x2 - b.x1) - Math.abs(a.x2 - a.x1))[0];
  const divider = page.segments.find(
    (s) =>
      Math.abs(s.x1 - s.x2) < 0.5 &&
      Math.abs(s.x1 - page.width / 2) < page.width * 0.09 &&
      Math.abs(s.y2 - s.y1) > page.height * 0.45,
  );
  const splitAt = rule ? (rule.x1 + rule.x2) / 2 : (divider?.x1 ?? page.width / 2);
  const lines = singleColumn
    ? groupTextRuns(page.runs, page.width, null)
    : Math.abs(splitAt - page.width / 2) > 0.5
      ? groupTextRuns(page.runs, page.width, splitAt)
      : page.lines;
  const top = divider ? Math.min(divider.y1, divider.y2) : null;
  const bottom = divider ? page.height - Math.max(divider.y1, divider.y2) : null;
  const footer = lines
    .filter((line) => line.baseline > page.height * 0.91)
    .flatMap((line) => {
      const format = footerLabel(line.text, page.number);
      return format ? [{ line, format }] : [];
    })[0];
  const anchors = lines
    .filter(
      (line) =>
        line.baseline > (rule?.y1 ?? page.height * 0.04) &&
        line.baseline < (footer?.line.baseline ?? page.height * 0.99) - 4 &&
        questionLabel(line.text),
    )
    .sort((a, b) => a.baseline - b.baseline || a.x - b.x);
  const starts = anchors.reduce<number[]>((seen, line) => {
    if (seen.every((x) => Math.abs(x - line.x) > page.width * 0.065)) seen.push(line.x);
    return seen;
  }, []);
  const leftStart = Math.min(
    ...anchors.filter((line) => line.x < splitAt - page.width * 0.08).map((l) => l.x),
  );
  const rightStart = Math.min(
    ...anchors
      .filter((line) => line.x >= splitAt && line.x < splitAt + page.width * 0.22)
      .map((l) => l.x),
  );
  const columns =
    divider || (Number.isFinite(leftStart) && Number.isFinite(rightStart))
      ? 2
      : anchors.length
        ? 1
        : null;
  const headerEnd = Math.min(
    rule?.y1 ?? top ?? (anchors[0] ? anchors[0].baseline - anchors[0].size * 0.6 : 0),
    page.height * 0.2,
  );
  const header = lines
    .filter((line) => line.baseline < headerEnd && !groupLabel.test(line.text))
    .sort((a, b) => a.baseline - b.baseline);
  const fields = studentFields.filter(([, pattern]) => header.some((l) => pattern.test(l.text)));
  const headerLines = header.filter((line) => !fields.some(([, regex]) => regex.test(line.text)));
  const leftEdge = rule
    ? Math.min(rule.x1, rule.x2)
    : Number.isFinite(leftStart)
      ? leftStart
      : null;
  const rightEdge = rule ? Math.max(rule.x1, rule.x2) : null;
  const gap =
    leftEdge !== null && rightEdge !== null && Number.isFinite(rightStart)
      ? 2 * rightStart - leftEdge - rightEdge
      : null;
  return {
    page: { ...page, lines },
    columns,
    extraColumns: starts.length > 2 && starts.every((x) => x < page.width * 0.82),
    leftMm: leftEdge === null ? null : mm(Math.max(0, leftEdge)),
    rightMm: rightEdge === null ? null : mm(Math.max(0, page.width - rightEdge)),
    topMm: top === null ? null : mm(top),
    bottomMm: bottom === null ? null : mm(bottom),
    gapMm: gap === null || gap < 0 ? null : mm(gap),
    rule,
    divider,
    footer,
    anchors,
    headerLines,
    studentFields: fields.map(([field]) => field),
    content: lines.filter(
      (line) => line.baseline >= headerEnd && line !== footer?.line && !header.includes(line),
    ),
  };
}
