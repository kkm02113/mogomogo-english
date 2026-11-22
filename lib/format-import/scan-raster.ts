import { createCanvas, loadImage, type Canvas } from '@napi-rs/canvas';
import { dirname, join } from 'node:path';
import type { PDFPageProxy } from 'pdfjs-dist';
import { mm } from './geometry.ts';

export const maxScanBytes = 12 * 1024 * 1024;
const maxPhotoPixels = 24_000_000;
const maxPagePixels = 4_500_000;
const maxPages = 20;
export const scanPaper = { A4: [210, 297], B4: [257, 364] } as const;
export type ScanPaper = keyof typeof scanPaper;

type ScanErrorCode =
  | 'SCAN_SIZE_LIMIT'
  | 'SCAN_INVALID'
  | 'SCAN_PAGE_LIMIT'
  | 'SCAN_PIXEL_LIMIT'
  | 'SCAN_PAGE_SIZE'
  | 'SCAN_NO_LAYOUT';

export class ScanLayoutError extends Error {
  readonly code: ScanErrorCode;

  constructor(code: ScanErrorCode) {
    super(code);
    this.name = 'ScanLayoutError';
    this.code = code;
  }
}

type ScanPageSize = { widthMm: number; heightMm: number };
export type ScanRaster = ScanPageSize & { canvas: Canvas };

export function isScanPdf(bytes: Uint8Array) {
  return new TextDecoder().decode(bytes.subarray(0, 1024)).includes('%PDF-');
}

export async function rasterizeScanPage(
  page: PDFPageProxy,
  dpi = 150,
  expectedSize?: ScanPageSize,
): Promise<ScanRaster> {
  const original = page.getViewport({ scale: 1 });
  const widthMm = mm(original.width);
  const heightMm = mm(original.height);
  if (
    !Number.isFinite(widthMm) ||
    !Number.isFinite(heightMm) ||
    heightMm <= widthMm ||
    widthMm < 100 ||
    heightMm > 500 ||
    (expectedSize &&
      (Math.abs(widthMm - expectedSize.widthMm) > 1 ||
        Math.abs(heightMm - expectedSize.heightMm) > 1))
  )
    throw new ScanLayoutError('SCAN_PAGE_SIZE');
  const viewport = page.getViewport({
    scale: Math.min(dpi / 72, Math.sqrt(maxPagePixels / (original.width * original.height))),
  });
  const width = Math.ceil(viewport.width);
  const height = Math.min(Math.ceil(viewport.height), Math.floor(maxPagePixels / width));
  const canvas = createCanvas(width, height);
  const context = canvas.getContext('2d');
  await page.render({
    canvas: null,
    canvasContext: context as unknown as CanvasRenderingContext2D,
    viewport,
    background: '#ffffff',
  }).promise;
  return { canvas, widthMm, heightMm };
}

function imageDimensions(bytes: Uint8Array): [number, number] | undefined {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const ascii = (start: number, end: number) =>
    new TextDecoder().decode(bytes.subarray(start, end));
  if (
    bytes.length >= 24 &&
    [137, 80, 78, 71, 13, 10, 26, 10].every((byte, index) => bytes[index] === byte) &&
    ascii(12, 16) === 'IHDR'
  )
    return [view.getUint32(16), view.getUint32(20)];

  if (bytes[0] === 0xff && bytes[1] === 0xd8) {
    let offset = 2;
    while (offset + 8 < bytes.length && bytes[offset++] === 0xff) {
      while (bytes[offset] === 0xff) offset++;
      const marker = bytes[offset++];
      if (marker === 0xd9 || marker === 0xda || offset + 7 > bytes.length) break;
      const length = view.getUint16(offset);
      if (length < 2 || offset + length > bytes.length) break;
      if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker) && length >= 7)
        return [view.getUint16(offset + 5), view.getUint16(offset + 3)];
      offset += length;
    }
  }

  if (bytes.length >= 30 && ascii(0, 4) === 'RIFF' && ascii(8, 12) === 'WEBP') {
    const type = ascii(12, 16);
    if (type === 'VP8X' && !(bytes[20] & 0x02)) {
      const uint24 = (offset: number) =>
        bytes[offset] + bytes[offset + 1] * 256 + bytes[offset + 2] * 65536;
      return [1 + uint24(24), 1 + uint24(27)];
    }
    if (type === 'VP8L' && bytes[20] === 0x2f) {
      const size = view.getUint32(21, true);
      return [(size & 0x3fff) + 1, ((size >>> 14) & 0x3fff) + 1];
    }
    if (type === 'VP8 ' && bytes[23] === 0x9d && bytes[24] === 1 && bytes[25] === 0x2a)
      return [view.getUint16(26, true) & 0x3fff, view.getUint16(28, true) & 0x3fff];
  }
}

export async function* readScanRasters(bytes: Uint8Array, paper: ScanPaper) {
  if (!bytes.length || bytes.length > maxScanBytes) throw new ScanLayoutError('SCAN_SIZE_LIMIT');
  try {
    if (!isScanPdf(bytes)) {
      const dimensions = imageDimensions(bytes);
      if (!dimensions || dimensions.some((size) => size <= 0))
        throw new ScanLayoutError('SCAN_INVALID');
      if (dimensions[0] * dimensions[1] > maxPhotoPixels)
        throw new ScanLayoutError('SCAN_PIXEL_LIMIT');
      const image = await loadImage(Buffer.from(bytes));
      if (image.width * image.height > maxPhotoPixels)
        throw new ScanLayoutError('SCAN_PIXEL_LIMIT');
      const ratio = Math.min(1, Math.sqrt(maxPagePixels / (image.width * image.height)));
      const canvas = createCanvas(Math.ceil(image.width * ratio), Math.ceil(image.height * ratio));
      const context = canvas.getContext('2d');
      context.fillStyle = 'white';
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      const [widthMm, heightMm] = scanPaper[paper];
      if (Math.abs(canvas.width / canvas.height / (widthMm / heightMm) - 1) > 0.12)
        throw new ScanLayoutError('SCAN_PAGE_SIZE');
      yield { canvas, widthMm, heightMm };
      return;
    }

    const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
    // Resolve the decoder at runtime so the Next server leaves the WASM as a file.
    const moduleApi = process.getBuiltinModule('node:module');
    const resolvePackage = moduleApi.createRequire(join(process.cwd(), 'package.json')).resolve;
    const wasmUrl = dirname(resolvePackage('pdfjs-dist/wasm/jbig2.wasm')) + '/';
    const task = pdfjs.getDocument({
      data: Uint8Array.from(bytes),
      maxImageSize: maxPhotoPixels,
      wasmUrl,
      useWorkerFetch: false,
      useSystemFonts: true,
      disableFontFace: true,
      verbosity: 0,
    });
    try {
      const document = await task.promise;
      if (document.numPages > maxPages) throw new ScanLayoutError('SCAN_PAGE_LIMIT');
      let size: ScanPageSize | undefined;
      for (let number = 1; number <= document.numPages; number++) {
        const page = await document.getPage(number);
        try {
          const raster = await rasterizeScanPage(page, 150, size);
          size ??= { widthMm: raster.widthMm, heightMm: raster.heightMm };
          yield raster;
        } finally {
          page.cleanup();
        }
      }
    } finally {
      await task.destroy();
    }
  } catch (error) {
    if (error instanceof ScanLayoutError) throw error;
    throw new ScanLayoutError('SCAN_INVALID');
  }
}
