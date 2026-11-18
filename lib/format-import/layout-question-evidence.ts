import { registry, type TypeId } from '../question-types/index.ts';
import type { LayoutProfile } from '../render/profile.ts';
import { countGlossEntries } from './gloss.ts';
import { mode } from './geometry.ts';
import {
  groupLabel,
  importMedian,
  questionLabel,
  type PageEvidence,
} from './layout-page-evidence.ts';
import type { PdfLine, TextPdfPage } from './text-pdf.ts';

function repeated<T extends string | number | boolean>(values: readonly T[]): T | null {
  const counts = new Map<T, number>();
  for (const value of values) counts.set(value, (counts.get(value) ?? 0) + 1);
  return [...counts].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
}
export { repeated as mostCommon };

const normalize = (text: string) => text.replace(/[^\p{L}\p{N}]/gu, '').toLowerCase();
const instructions = (Object.entries(registry) as [TypeId, (typeof registry)[TypeId]][]).map(
  ([id, value]) => [id, normalize(value.stemTemplate)] as const,
);

function matchingType(stem: string) {
  const text = normalize(stem);
  const choices = instructions.filter(
    ([, instruction]) => instruction && text.includes(instruction),
  );
  return choices.length === 1 ? choices[0][0] : null;
}

function boxContains(page: TextPdfPage, line: PdfLine) {
  return page.rectangles.some(
    (box) =>
      line.x >= box.x - 2 &&
      line.x + line.width <= box.x + box.width + 2 &&
      line.baseline >= box.y &&
      line.baseline <= box.y + box.height,
  );
}

function choicePattern(lines: PdfLine[]) {
  const choices = [
    ['circled', (line: string) => line.match(/[①②③④⑤](?=\s)/g)?.map((x) => '①②③④⑤'.indexOf(x))],
    [
      'paren',
      (line: string) => [...line.matchAll(/(?:^|\s)\(([1-5])\)(?=\s)/g)].map((x) => +x[1] - 1),
    ],
    [
      'alpha',
      (line: string) =>
        [...line.matchAll(/(?:^|\s)([A-E])[.)]?(?=\s)/g)].map((x) => 'ABCDE'.indexOf(x[1])),
    ],
  ] as const;
  for (const [marker, marks] of choices) {
    const series = lines.flatMap((line) => {
      const values = marks(line.text) ?? [];
      return values.map((value) => ({ value, line }));
    });
    const end = series.findIndex(
      ({ value }, index) =>
        value === 4 &&
        index >= 4 &&
        series.slice(index - 4, index + 1).every((item, j) => item.value === j),
    );
    if (end !== -1) {
      const options = series.slice(end - 4, end + 1).map((item) => item.line);
      return { marker, inline: new Set(options).size < 5, options };
    }
  }
  return null;
}

export function questionEvidence(pages: PageEvidence[], columns: 1 | 2) {
  const choices: NonNullable<ReturnType<typeof choicePattern>>[] = [];
  const blueprint = new Map<number, TypeId>();
  const seenNumbers = new Set<number>();
  const duplicateNumbers = new Set<number>();
  const pointFormats: LayoutProfile['points']['format'][] = [];
  const bodyLines: PdfLine[] = [];
  const bodyLeading: number[] = [];
  const givenBoxes: boolean[] = [];
  const summaryBoxes: boolean[] = [];
  const groupBoxes: boolean[] = [];
  const stemSizes: number[] = [];
  const stemWeights: number[] = [];
  const numberSizes: number[] = [];
  const numberWeights: number[] = [];
  const formats: LayoutProfile['type']['number']['format'][] = [];
  for (const { page, content, anchors } of pages) {
    for (const group of content.filter((line) => groupLabel.test(line.text)))
      groupBoxes.push(boxContains(page, group));
    for (const anchor of anchors) {
      const label = questionLabel(anchor.text)!;
      const number = Number(label[1] || label[3]);
      const format = label[2] === '.' ? 'n.' : label[2] === ')' ? 'n)' : '[n]';
      formats.push(format);
      const numberRun = anchor.runs[0];
      if (numberRun) {
        numberSizes.push(numberRun.size);
        if (numberRun.boldCode !== null) numberWeights.push(numberRun.boldCode);
      }
      const stemRuns = anchor.runs.slice(1);
      stemSizes.push(mode(stemRuns.map((run) => run.size)) ?? anchor.size);
      stemWeights.push(...stemRuns.flatMap((r) => (r.boldCode === null ? [] : [r.boldCode])));
      const lane = (line: PdfLine) => columns === 1 || line.column === anchor.column;
      const next = anchors.find((line) => lane(line) && line.baseline > anchor.baseline);
      const block = content
        .filter(
          (line) =>
            lane(line) &&
            line.baseline >= anchor.baseline &&
            line.baseline < (next?.baseline ?? page.height),
        )
        .sort((a, b) => a.baseline - b.baseline);
      const choice = choicePattern(block);
      if (choice) choices.push(choice);
      const stem = block
        .slice(0, 4)
        .filter((line) => !choice?.options.includes(line))
        .map((line) => line.text)
        .join(' ');
      const type = matchingType(stem);
      if (seenNumbers.has(number)) duplicateNumbers.add(number);
      seenNumbers.add(number);
      if (type && number > 0) blueprint.set(number, type);
      const marks = block.find((line) =>
        /(?:\[\s*\d\s*점\s*\]|\(\s*\d\s*점\s*\))$/.test(line.text),
      );
      if (marks) pointFormats.push(/\[\s*\d\s*점/.test(marks.text) ? '[n점]' : '(n점)');
      const body = block.filter(
        (line) =>
          line !== anchor &&
          /[A-Za-z]{2}/.test(line.text) &&
          !/[가-힣]/.test(line.text) &&
          !groupLabel.test(line.text) &&
          !countGlossEntries(line.text) &&
          !choice?.options.includes(line),
      );
      bodyLines.push(...body);
      for (let i = 1; i < body.length; i++) {
        const gap = body[i].baseline - body[i - 1].baseline;
        if (gap >= body[i].size && gap <= body[i].size * 1.9) bodyLeading.push(gap);
      }
      if (type === 'insertion' && body[0]) givenBoxes.push(boxContains(page, body[0]));
      if (type === 'summary') {
        const summary = body.find(
          (line, index) =>
            /\(A\)/.test(line.text) &&
            body.slice(index, index + 3).some((l) => /\(B\)/.test(l.text)),
        );
        if (summary) summaryBoxes.push(boxContains(page, summary));
      }
    }
  }
  return {
    questions: formats.length,
    blueprint: [...blueprint]
      .filter(([number]) => !duplicateNumbers.has(number))
      .sort((a, b) => a[0] - b[0])
      .map(([number, typeId]) => ({ number, typeId })),
    numberFormat: repeated(formats),
    numberSize: mode(numberSizes),
    numberWeight: repeated(numberWeights),
    stemSize: mode(stemSizes),
    stemWeight: repeated(stemWeights),
    pointFormat:
      new Set(pointFormats).size > 1
        ? null
        : (pointFormats[0] ?? (formats.length ? ('none' as const) : null)),
    choiceMarker: repeated(choices.map((choice) => choice.marker)),
    choiceInline: repeated(choices.map((choice) => choice.inline)),
    bodySize: mode(bodyLines.map((line) => line.size)),
    bodyFamily: mode(
      bodyLines.filter((line) => line.familyCode > 0).map((line) => line.familyCode),
    ),
    bodyLeading: importMedian(bodyLeading),
    givenBox: repeated(givenBoxes),
    summaryBox: repeated(summaryBoxes),
    groupBox: repeated(groupBoxes),
  };
}
