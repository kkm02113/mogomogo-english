import { open } from 'node:fs/promises';
import { importScanLayout } from '../lib/format-import/import-scan-layout.ts';
import { maxScanBytes, ScanLayoutError } from '../lib/format-import/scan-raster.ts';

async function readInput(path) {
  const file = await open(path, 'r');
  try {
    const stat = await file.stat();
    if (!stat.isFile()) throw new Error('SCAN_FILE_UNAVAILABLE');
    if (stat.size === 0 || stat.size > maxScanBytes) throw new ScanLayoutError('SCAN_SIZE_LIMIT');
    const buffer = Buffer.alloc(stat.size + 1);
    const { bytesRead } = await file.read(buffer, 0, buffer.length, 0);
    if (bytesRead !== stat.size) throw new Error('SCAN_FILE_UNAVAILABLE');
    return buffer.subarray(0, bytesRead);
  } finally {
    await file.close();
  }
}

const [path, paper, ...rest] = process.argv.slice(2);
if (!path || rest.length || (paper && paper !== 'A4' && paper !== 'B4')) {
  console.error(
    'Usage: node --experimental-strip-types scripts/import-scan-layout.mjs <file> [A4|B4]',
  );
  process.exitCode = 1;
} else {
  try {
    const result = await importScanLayout(await readInput(path), { paper });
    console.log(JSON.stringify(result, null, 2));
  } catch (error) {
    console.error(error instanceof ScanLayoutError ? error.code : 'SCAN_FILE_UNAVAILABLE');
    process.exitCode = 1;
  }
}
