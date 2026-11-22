export type Rotation = 0 | 90 | 180 | 270;
export const rotations = [0, 90, 180, 270] as const;
export const photoMimeTypes = ['image/jpeg', 'image/png', 'image/webp'] as const;
export const maxPhotos = 8;
export const maxPhotoBytes = 8 * 1024 * 1024;
export const maxPassageChars = 4000;
export const maxPhotoPassages = 15;

export type Recognition = { text: string; confidence: number; paragraphs?: string[] };
export type ReadRotation = (rotation: Rotation) => Promise<Recognition>;
export type OcrBox = {
  rawValue: string;
  boundingBox: { x: number; y: number; width: number; height: number };
};

export const latinWordPattern =
  /\p{Script=Latin}[\p{Script=Latin}\p{M}]*(?:['’-]\p{Script=Latin}[\p{Script=Latin}\p{M}]*)*/gu;
const excludedLine = /^(?:[①②③④⑤]|\([A-Ea-e]\)|(?:해석|어휘 정리|주요 문장)(?:\s|$)|\*+\s*\w)/u;

export function englishWordCount(text: string) {
  return text.match(latinWordPattern)?.length ?? 0;
}

export function readOcrBoxes(boxes: readonly OcrBox[]) {
  const sorted = boxes
    .filter(({ boundingBox: box }) => box.width >= box.height)
    .sort((a, b) => a.boundingBox.y - b.boundingBox.y || a.boundingBox.x - b.boundingBox.x);
  if (!sorted.length) return '';
  const leftEdge = Math.min(...sorted.map(({ boundingBox: box }) => box.x));
  const rightEdge = Math.max(...sorted.map(({ boundingBox: box }) => box.x + box.width));
  for (const fraction of [0.5, 0.4, 0.6]) {
    const middle = leftEdge + (rightEdge - leftEdge) * fraction;
    // A line can extend slightly past a guessed gutter and still belong to its column.
    const left = sorted.filter(({ boundingBox: box }) => box.x + box.width * 0.9 <= middle);
    const right = sorted.filter(({ boundingBox: box }) => box.x + box.width * 0.1 >= middle);
    const sameRows = left.filter(({ boundingBox: a }) =>
      right.some(({ boundingBox: b }) => a.y < b.y + b.height && b.y < a.y + a.height),
    );
    if (left.length < 2 || right.length < 2 || sameRows.length < 2) continue;
    const shared = sorted.filter((box) => !left.includes(box) && !right.includes(box));
    return [shared, left, right]
      .filter((column) => column.length)
      .map(linesAsText)
      .join('\n\n');
  }
  return linesAsText(sorted);
}

function linesAsText(lines: readonly OcrBox[]) {
  return lines
    .map((line, index) => {
      const previous = lines[index - 1]?.boundingBox;
      const box = line.boundingBox;
      const gap =
        previous &&
        box.y - previous.y - previous.height > 2.5 * Math.max(previous.height, box.height);
      return (gap ? '\n' : '') + line.rawValue.trim();
    })
    .join('\n');
}

export function extractPhotoPassages(result: Recognition) {
  const blocks = result.paragraphs?.length ? result.paragraphs : result.text.split(/\n\s*\n+/);
  const passages = blocks.flatMap((block) => {
    const groups: string[] = [];
    let lines: string[] = [];
    const flush = () => {
      const text = lines.join(' ').replace(/\s+/g, ' ').trim();
      lines = [];
      if (text.length <= maxPassageChars && englishWordCount(text) >= 12) groups.push(text);
    };
    for (const input of block.split(/\r?\n/)) {
      const line = input.trim();
      const korean = line.match(/[가-힣]/g)?.length ?? 0;
      if (!line || excludedLine.test(line) || korean > Math.max(2, englishWordCount(line))) {
        flush();
        continue;
      }
      if (englishWordCount(line) || lines.length) lines.push(line);
    }
    flush();
    return groups;
  });
  return [...new Set(passages)].slice(0, maxPhotoPassages);
}

export async function recognizePhoto(preferred: Rotation, read: ReadRotation, signal: AbortSignal) {
  const order: Rotation[] = [preferred, 90, 270, 180, 0];
  let best = { rotation: preferred, passages: [] as string[], score: -1 };
  for (const rotation of new Set(order)) {
    signal.throwIfAborted();
    const result = await read(rotation);
    signal.throwIfAborted();
    const passages = extractPhotoPassages(result);
    const words = passages.reduce((total, text) => total + englishWordCount(text), 0);
    const score = words ? Math.min(160, words) * (Math.max(0, result.confidence) / 100) ** 2 : 0;
    if (score > best.score) best = { rotation, passages, score };
    if (result.confidence >= 75 && words >= 24) return { rotation, passages };
  }
  return { rotation: best.rotation, passages: best.passages };
}
