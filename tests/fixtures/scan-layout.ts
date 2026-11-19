import { createCanvas, type Canvas } from '@napi-rs/canvas';
import { PDFDocument } from 'pdf-lib';
import { rasterizeScanPage } from '../../lib/format-import/scan-raster.ts';

export async function rasterizeFixture(pdf: Uint8Array) {
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const task = pdfjs.getDocument({ data: Uint8Array.from(pdf), verbosity: 0 });
  try {
    const document = await task.promise;
    return await rasterizeScanPage(await document.getPage(1), 150);
  } finally {
    await task.destroy();
  }
}

export function simulatedScan(source: Canvas, degrees: number, seed: number) {
  const { width, height } = source;
  const canvas = createCanvas(width, height);
  const context = canvas.getContext('2d');
  context.fillStyle = '#fff';
  context.fillRect(0, 0, width, height);
  context.save();
  context.translate(width / 2, height / 2);
  context.rotate((degrees * Math.PI) / 180);
  context.drawImage(source, -width / 2, -height / 2);
  context.restore();

  const next = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 2 ** 32;
  };
  const noise = Math.round(width * height * 0.0015);
  for (let i = 0; i < noise; i++) {
    context.fillStyle = i % 3 === 0 ? '#fff' : '#777';
    context.fillRect(Math.floor(next() * width), Math.floor(next() * height), 1, 1);
  }
  return canvas;
}

export async function imageOnlyPdf(bytes: Uint8Array, widthMm: number, heightMm: number) {
  const pdf = await PDFDocument.create();
  const width = (widthMm * 72) / 25.4;
  const height = (heightMm * 72) / 25.4;
  const image = await pdf.embedPng(bytes);
  pdf.addPage([width, height]).drawImage(image, { x: 0, y: 0, width, height });
  return pdf.save();
}
