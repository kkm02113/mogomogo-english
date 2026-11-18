import { round } from '../calibration/statistics.ts';

export type Point = [number, number];
export type Segment = { x1: number; y1: number; x2: number; y2: number; widthPt: number };
export type Rectangle = { x: number; y: number; width: number; height: number; widthPt: number };
export const mm = (points: number) => round((points * 25.4) / 72, 3);

export function fontExtents(ascent?: number, descent?: number) {
  if (!Number.isFinite(ascent) || !Number.isFinite(descent) || ascent! <= descent!) {
    return { ascent: 0.8, descent: -0.2, fallback: true };
  }
  return { ascent: ascent!, descent: descent!, fallback: false };
}

export function fontFamilyCode(originalName: string, fallbackName = ''): number {
  const name = originalName || fallbackName;
  return /sans|helvetica|arial|gothic|고딕/i.test(name)
    ? 2
    : /serif|times|roman|myeong|myung|batang|명조|바탕/i.test(name)
      ? 1
      : 0;
}

export function point(matrix: readonly number[], x: number, y: number): Point {
  return [matrix[0] * x + matrix[2] * y + matrix[4], matrix[1] * x + matrix[3] * y + matrix[5]];
}

function compose(a: readonly number[], b: readonly number[]): number[] {
  return [
    a[0] * b[0] + a[2] * b[1],
    a[1] * b[0] + a[3] * b[1],
    a[0] * b[2] + a[2] * b[3],
    a[1] * b[2] + a[3] * b[3],
    a[0] * b[4] + a[2] * b[5] + a[4],
    a[1] * b[4] + a[3] * b[5] + a[5],
  ];
}

export function mode(values: readonly number[]): number | null {
  const counts = new Map<number, number>();
  for (const value of values) {
    const key = round(value, 1);
    counts.set(key, (counts.get(key) || 0) + 1);
  }
  return [...counts].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0]?.[0] ?? null;
}

// PDF.js 6 constructPath encodes numeric DrawOPS (0 move, 1 line, 2/3 curves, 4 close).
export function readVectors(
  list: { fnArray: number[]; argsArray: unknown[][] },
  ops: Record<string, number>,
  viewport: readonly number[],
) {
  const segments: Segment[] = [];
  const rectangles: Rectangle[] = [];
  const stack: { matrix: number[]; width: number }[] = [];
  let matrix = [1, 0, 0, 1, 0, 0];
  let width = 1;
  let largestRasterArea = 0;
  for (let index = 0; index < list.fnArray.length; index++) {
    const op = list.fnArray[index];
    const args = list.argsArray[index];
    if (op === ops.save || op === ops.paintFormXObjectBegin) {
      stack.push({ matrix: [...matrix], width });
      if (op === ops.paintFormXObjectBegin && Array.isArray(args[0]))
        matrix = compose(matrix, args[0]);
    } else if (op === ops.restore || op === ops.paintFormXObjectEnd) {
      const saved = stack.pop();
      if (saved) ({ matrix, width } = saved);
    } else if (op === ops.transform) matrix = compose(matrix, args as number[]);
    else if (op === ops.setLineWidth) width = Number(args[0]);
    else if (op === ops.paintImageXObject || op === ops.paintInlineImageXObject) {
      const [a, b, c, d] = compose(viewport, matrix);
      largestRasterArea = Math.max(largestRasterArea, Math.abs(a * d - b * c));
    } else if (op === ops.constructPath) {
      const paint = Number(args[0]);
      const strokes = [
        ops.stroke,
        ops.closeStroke,
        ops.fillStroke,
        ops.eoFillStroke,
        ops.closeFillStroke,
        ops.closeEOFillStroke,
      ];
      if (![...strokes, ops.fill, ops.eoFill].includes(paint)) continue;
      const data = (args[1] as unknown[] | null)?.[0];
      if (!ArrayBuffer.isView(data)) continue;
      const path = Array.from(data as Float32Array);
      const transform = compose(viewport, matrix);
      const stroke = round(
        width * Math.sqrt(Math.abs(transform[0] * transform[3] - transform[1] * transform[2])),
        3,
      );
      let current: Point | null = null;
      let start: Point | null = null;
      let vertices: Point[] = [];
      let curved = false;
      const add = (from: Point, to: Point) => {
        if (strokes.includes(paint))
          segments.push({ x1: from[0], y1: from[1], x2: to[0], y2: to[1], widthPt: stroke });
      };
      for (let i = 0; i < path.length; ) {
        const code = path[i++];
        if (code === 0 || code === 1) {
          const next = point(transform, path[i++], path[i++]);
          if (code === 0) {
            start = next;
            vertices = [next];
            curved = false;
          } else {
            if (current) add(current, next);
            vertices.push(next);
          }
          current = next;
        } else if (code === 2 || code === 3) {
          const size = code === 2 ? 6 : 4;
          current = point(transform, path[i + size - 2], path[i + size - 1]);
          curved = true;
          i += size;
        } else if (code === 4) {
          if (current && start) add(current, start);
          if (!curved && vertices.length === 4) {
            const xs = [...new Set(vertices.map((p) => round(p[0], 2)))];
            const ys = [...new Set(vertices.map((p) => round(p[1], 2)))];
            if (xs.length === 2 && ys.length === 2)
              rectangles.push({
                x: Math.min(...xs),
                y: Math.min(...ys),
                width: Math.abs(xs[1] - xs[0]),
                height: Math.abs(ys[1] - ys[0]),
                widthPt: stroke,
              });
          }
          current = start;
        } else break;
      }
    }
  }
  return {
    segments,
    rectangles: rectangles.filter((r) => r.width > 10 && r.height > 5),
    largestRasterArea,
  };
}
