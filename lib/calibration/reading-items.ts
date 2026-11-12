import type { PdfLine, TextPdfDocument } from '../format-import/text-pdf.ts';
import { countGlossEntries } from '../format-import/gloss.ts';

const types = [
  'purpose',
  'mood_change',
  'claim',
  'implied_meaning',
  'gist',
  'topic',
  'title',
  'chart',
  'content_mismatch',
  'notice_mismatch',
  'notice_match',
  'grammar',
  'vocab_context',
  'blank',
  'blank',
  'blank',
  'blank',
  'irrelevant',
  'order',
  'order',
  'insertion',
  'insertion',
  'summary',
  'long_title',
  'long_vocab',
  'long_order',
  'reference',
  'long_content_mismatch',
] as const;
export type ReadingType = (typeof types)[number];
export function typeForNumber(number: number): ReadingType {
  const type = types[number - 18];
  if (!type) throw new RangeError('INVALID_READING_NUMBER');
  return type;
}
export type ReadingItem = {
  number: number;
  typeId: ReadingType;
  passage: string;
  choices: string[];
  answer?: number;
  glossCount: number;
  sharedPassageKey: string;
  visualOnly: boolean;
};
type Block = { number: number; lines: PdfLine[]; shared: { key: string; lines: PdfLine[] } | null };
const inlineNumbers = new Set([25, 29, 30, 35, 38, 39, 42, 44]);

function bodyText(lines: PdfLine[]) {
  return lines
    .filter((line) => !countGlossEntries(line.text) && !/[가-힣]/.test(line.text))
    .map((line) =>
      line.text
        .replace(/\([A-Ea-e]\)/g, '')
        .replace(/[①②③④⑤]/g, '')
        .replace(/\[\s*[23]\s*점\s*\]/g, '')
        .trim(),
    )
    .filter((text) => /[A-Za-z]{2}/.test(text))
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** The caller must keep passages, choices and answers in memory; only aggregate metrics may persist. */
export function readReadingItems(
  document: TextPdfDocument,
  answerKey: ReadonlyMap<number, number>,
): ReadingItem[] {
  const blocks: Block[] = [];
  let current: Block | null = null;
  let shared: { key: string; lines: PdfLine[]; first: number; last: number } | null = null;
  let collectShared = false;
  for (const page of document.pages) {
    if (page.rotation !== 0 || page.hasNonHorizontalText) continue;
    const lines = page.lines
      .filter(
        (line) =>
          line.baseline > page.height * 0.14 &&
          line.baseline < page.height * 0.96 &&
          !(line.baseline > page.height * 0.85 && /^[\d\s/·-]+$/.test(line.text)),
      )
      .sort((a, b) => a.column - b.column || a.y - b.y);
    for (const line of lines) {
      const group = line.text.match(/^\s*\[\s*(\d{1,2})\s*[~～-]\s*(\d{1,2})\s*\]/);
      if (group) {
        const first = Number(group[1]),
          last = Number(group[2]);
        const sharesPassage = (first === 41 && last === 42) || (first === 43 && last === 45);
        shared = sharesPassage ? { key: `${first}-${last}`, first, last, lines: [] } : null;
        current = null;
        collectShared = sharesPassage;
        continue;
      }
      const anchor = line.text.match(/^\s*(\d{1,2})\.(?:\s|$)/);
      const number = anchor ? Number(anchor[1]) : null;
      if (number !== null && number >= 1 && number <= 45) {
        collectShared = false;
        current = {
          number,
          lines: [],
          shared: shared && number >= shared.first && number <= shared.last ? shared : null,
        };
        if (number >= 18) blocks.push(current);
        continue;
      }
      if (collectShared && shared) shared.lines.push(line);
      else if (current) current.lines.push(line);
    }
  }
  return blocks.map((block) => {
    const choices = new Map<number, string>();
    const passageLines: PdfLine[] = [];
    let choice: number | null = null;
    let summary = false;
    for (const line of block.lines) {
      if (countGlossEntries(line.text)) continue;
      if (
        block.number === 40 &&
        passageLines.some((line) => /[A-Za-z]{2}/.test(line.text) && !/[가-힣]/.test(line.text)) &&
        /\([AB]\)/.test(line.text)
      )
        summary = true;
      const markers =
        !inlineNumbers.has(block.number) && /^[①②③④⑤]/.test(line.text)
          ? [...line.text.matchAll(/[①②③④⑤]/g)]
          : [];
      if (markers.length) {
        for (let i = 0; i < markers.length; i++) {
          choice = '①②③④⑤'.indexOf(markers[i][0]) + 1;
          const start = markers[i].index! + 1;
          choices.set(choice, line.text.slice(start, markers[i + 1]?.index).trim());
        }
      } else if (choice !== null) choices.set(choice, `${choices.get(choice)} ${line.text}`.trim());
      else if (!summary) passageLines.push(line);
    }
    const ordered = [1, 2, 3, 4, 5].map((number) => choices.get(number));
    const validChoices = ordered.every((text): text is string => !!text?.trim())
      ? (ordered as string[])
      : [];
    const source = block.shared?.lines || passageLines;
    return {
      number: block.number,
      typeId: typeForNumber(block.number),
      passage: bodyText(source),
      choices: validChoices,
      answer: validChoices.length ? answerKey.get(block.number) : undefined,
      glossCount: (block.shared?.lines || block.lines).reduce(
        (sum, line) => sum + countGlossEntries(line.text),
        0,
      ),
      sharedPassageKey: block.shared?.key || String(block.number),
      visualOnly: block.number === 25,
    };
  });
}
