import { round } from '../calibration/statistics.ts';
import { defaultPrintMetrics } from '../render/profile.ts';
import type { ScanRaster } from './scan-raster.ts';

type Ink = { pixels: Uint8Array; width: number; height: number };
type Span = { start: number; end: number };

function inkFromRaster({ canvas }: ScanRaster): Ink {
  const { width, height } = canvas;
  const rgba = canvas.getContext('2d').getImageData(0, 0, width, height).data;
  const pixels = new Uint8Array(width * height);
  for (let i = 0; i < pixels.length; i++) {
    const j = i * 4;
    const alpha = rgba[j + 3] / 255;
    pixels[i] = Number((rgba[j] + rgba[j + 1] + rgba[j + 2]) * alpha + 765 * (1 - alpha) < 525);
  }
  return { pixels, width, height };
}

function deskew({ pixels, width, height }: Ink) {
  const xCenter = width / 2;
  const yCenter = height / 2;
  const points: number[] = [];
  for (let y = Math.ceil(height * 0.03); y < height * 0.94; y += 3)
    for (let x = Math.ceil(width * 0.04); x < width * 0.96; x += 3)
      if (pixels[y * width + x]) points.push(x - xCenter, y);
  if (points.length < 120) return null;

  const buckets = new Uint32Array(height);
  const score = (degrees: number) => {
    const slope = Math.tan((degrees * Math.PI) / 180);
    buckets.fill(0);
    for (let i = 0; i < points.length; i += 2) {
      const row = Math.round(points[i + 1] - slope * points[i]);
      if (row >= 0 && row < height) buckets[row]++;
    }
    // Three-row smoothing reduces the dependence on pixel grid and bin rounding.
    let energy = 0;
    for (let y = 1; y < height - 1; y++) {
      const count = buckets[y - 1] + buckets[y] + buckets[y + 1];
      energy += count * count;
    }
    return energy;
  };

  let best = { angle: 0, energy: score(0) };
  for (let step = -12; step <= 12; step++) {
    const angle = step / 4;
    const energy = score(angle);
    if (energy > best.energy) best = { angle, energy };
  }
  const coarse = best.angle;
  for (let step = -4; step <= 4; step++) {
    const angle = coarse + step / 20;
    if (Math.abs(angle) > 3) continue;
    const energy = score(angle);
    if (energy > best.energy) best = { angle, energy };
  }

  const angle = round(best.angle, 2);
  if (!angle) return { pixels, width, height, angle };
  const corrected = new Uint8Array(pixels.length);
  const radians = (angle * Math.PI) / 180;
  const sine = Math.sin(radians);
  const cosine = Math.cos(radians);
  for (let y = 0; y < height; y++) {
    const dy = y - yCenter;
    for (let x = 0; x < width; x++) {
      if (!pixels[y * width + x]) continue;
      const dx = x - xCenter;
      const column = Math.round(xCenter + dx * cosine + dy * sine);
      const row = Math.round(yCenter - dx * sine + dy * cosine);
      if (column >= 0 && column < width && row >= 0 && row < height)
        corrected[row * width + column] = 1;
    }
  }
  return { pixels: corrected, width, height, angle };
}

function longestSpan(samples: Uint32Array, passes: (value: number) => boolean, maxGap = 0) {
  let best: Span = { start: 0, end: 0 };
  let start = -1;
  let last = -1;
  for (let i = 0; i < samples.length; i++) {
    if (!passes(samples[i])) continue;
    if (i - last > maxGap + 1 || start < 0) start = i;
    last = i;
    if (i + 1 - start > best.end - best.start) best = { start, end: i + 1 };
  }
  return best;
}

function headerLine({ width, height, pixels }: Ink) {
  const row = new Uint32Array(width);
  let best = { y: 0, start: 0, end: 0 };
  for (let y = Math.floor(height * 0.04); y <= height * 0.2; y++) {
    let count = 0;
    for (let x = 0; x < width; x++) {
      let hasInk = 0;
      for (let offset = -3; offset <= 3; offset++) hasInk |= pixels[(y + offset) * width + x];
      row[x] = hasInk;
      count += row[x];
    }
    if (count < width * 0.53) continue;
    const span = longestSpan(row, (value) => value > 0, 5);
    if (span.end - span.start > best.end - best.start) best = { y, ...span };
  }
  return best.end - best.start >= width * 0.6 ? best : null;
}

function centralDivider({ width, height, pixels }: Ink) {
  const column = new Uint32Array(height);
  const top = Math.floor(height * 0.15);
  const bottom = Math.floor(height * 0.88);
  let best: (Span & { x: number }) | null = null;
  for (let x = Math.floor(width * 0.35); x <= width * 0.65; x++) {
    let count = 0;
    for (let y = 0; y < height; y++) {
      const offset = y * width + x;
      column[y] = Number(
        !!(
          pixels[offset - 2] ||
          pixels[offset - 1] ||
          pixels[offset] ||
          pixels[offset + 1] ||
          pixels[offset + 2]
        ),
      );
      if (y >= top && y < bottom) count += column[y];
    }
    if (count < (bottom - top) * 0.64) continue;
    const span = longestSpan(column, (value) => value > 0, 8);
    if (
      span.end - span.start > height * 0.45 &&
      (!best || span.end - span.start > best.end - best.start)
    )
      best = { x, ...span };
  }
  return best;
}

function isolatedFooter({ width, height, pixels }: Ink, heightMm: number) {
  const scale = height / heightMm;
  const bands: { start: number; end: number; left: number; right: number }[] = [];
  for (let y = Math.floor(height - 45 * scale); y < height - 2 * scale; y++) {
    let left = width;
    let right = 0;
    let count = 0;
    for (let x = Math.floor(width * 0.04); x < width * 0.96; x++) {
      const i = y * width + x;
      if (!pixels[i] || !(pixels[i - 1] || pixels[i + 1] || pixels[i - width] || pixels[i + width]))
        continue;
      left = Math.min(left, x);
      right = x;
      count++;
    }
    if (count < 2) continue;
    const band = bands.at(-1);
    if (band && y - band.end <= 2) {
      band.end = y;
      band.left = Math.min(band.left, left);
      band.right = Math.max(band.right, right);
    } else bands.push({ start: y, end: y, left, right });
  }
  const realBands = bands.filter((band) => band.end - band.start >= scale * 0.7);
  const last = realBands.at(-1);
  if (
    !last ||
    height - last.start > 26 * scale ||
    last.end - last.start > 5 * scale ||
    last.right - last.left > width * 0.24
  )
    return null;
  const previous = realBands.at(-2);
  return previous && last.start - previous.end < 4 * scale ? null : last.start;
}

function bodyProjection(ink: Ink, top: number, bottom: number, dividerX?: number) {
  const { width, pixels } = ink;
  const values = new Uint32Array(width);
  for (let y = top; y < bottom; y++)
    for (let x = 2; x < width - 2; x++) values[x] += pixels[y * width + x];
  if (dividerX !== undefined)
    values.fill(0, Math.max(0, dividerX - 3), Math.min(width, dividerX + 4));
  return values;
}

function findGutter(projection: Uint32Array, start: number, end: number, rows: number) {
  const center = (start + end) / 2;
  const span = end - start;
  if (span < projection.length * 0.35) return null;
  const left = Math.round(center - span * 0.095);
  const right = Math.round(center + span * 0.095);
  const inkThreshold = Math.max(3, Math.round(rows * 0.013));
  const gutter = longestSpan(projection.slice(left, right), (value) => value <= inkThreshold, 1);
  if (gutter.end - gutter.start < span * 0.021 || gutter.start === 0 || gutter.end === right - left)
    return null;
  const absolute = { start: left + gutter.start, end: left + gutter.end };
  const leftInk = projection.slice(start, absolute.start).reduce((sum, value) => sum + value, 0);
  const rightInk = projection.slice(absolute.end, end).reduce((sum, value) => sum + value, 0);
  return Math.min(leftInk, rightInk) > 0.18 * Math.max(leftInk, rightInk) ? absolute : null;
}

export function measureScanRaster(raster: ScanRaster) {
  const ink = deskew(inkFromRaster(raster));
  if (!ink) return null;
  const { width, height, angle } = ink;
  const mmX = (px: number) => round((px / width) * raster.widthMm, 2);
  const mmY = (px: number) => round((px / height) * raster.heightMm, 2);
  const header = headerLine(ink);
  const divider = centralDivider(ink);
  const footer = divider ? null : isolatedFooter(ink, raster.heightMm);
  const top = Math.round(
    divider?.start ??
      (header
        ? header.y + (height * defaultPrintMetrics.headerGapMm) / raster.heightMm
        : height * 0.145),
  );
  const bottom = Math.round(divider?.end ?? height * 0.9);
  if (bottom - top < height * 0.4) return null;

  const raw = bodyProjection(ink, top, bottom, divider?.x);
  const active = (value: number) => value >= Math.max(4, (bottom - top) * 0.024);
  const edges = raw.map((value) => Number(active(value)));
  const left =
    header?.start ?? edges.findIndex((value, index) => value > 0 && index > width * 0.025);
  const right =
    header?.end ?? edges.findLastIndex((value, index) => value > 0 && index < width * 0.975) + 1;
  if (left < 0 || right - left < width * 0.25) return null;

  const gutter = findGutter(raw, left, right, bottom - top);
  const columns = gutter || divider ? (2 as const) : (1 as const);
  const gap = gutter && header ? 2 * gutter.end - left - right : null;
  return {
    angle,
    columns,
    divider: !!divider,
    headerRule: !!header,
    gapMm: gap !== null && gap >= 0 && gap <= width * 0.1 ? mmX(gap) : null,
    marginMm: {
      left: mmX(left),
      right: mmX(width - right),
      top: header || divider ? mmY(top) : null,
      bottom: divider
        ? mmY(height - bottom)
        : footer === null
          ? null
          : round(mmY(height - footer) + defaultPrintMetrics.footerGapMm, 2),
    },
  };
}
