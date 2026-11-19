import { open } from 'node:fs/promises';
import {
  importTextPdfLayout,
  maxTextLayoutPdfBytes,
  TextLayoutImportError,
} from '../lib/format-import/import-layout.ts';

async function readPdf(path) {
  const file = await open(path, 'r');
  try {
    const stat = await file.stat();
    if (!stat.isFile()) throw new Error('PDF_FILE_UNREADABLE');
    if (stat.size === 0 || stat.size > maxTextLayoutPdfBytes)
      throw new TextLayoutImportError('PDF_SIZE_LIMIT');

    const buffer = Buffer.alloc(stat.size + 1);
    const { bytesRead } = await file.read(buffer, 0, buffer.length, 0);
    if (bytesRead !== stat.size) throw new Error('PDF_FILE_CHANGED');
    return buffer.subarray(0, bytesRead);
  } finally {
    await file.close();
  }
}

if (process.argv.length !== 3) {
  console.error('Usage: node --experimental-strip-types scripts/import-text-layout.mjs <pdf>');
  process.exitCode = 1;
} else {
  try {
    const result = await importTextPdfLayout(await readPdf(process.argv[2]));
    console.log(JSON.stringify(result, null, 2));
  } catch (error) {
    console.error(error instanceof TextLayoutImportError ? error.code : 'PDF_FILE_UNAVAILABLE');
    process.exitCode = 1;
  }
}
