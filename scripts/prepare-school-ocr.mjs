import { copyFile, mkdir } from 'node:fs/promises';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const worker = require.resolve('tesseract.js/dist/worker.min.js');
const requireWorker = createRequire(worker);
const output = new URL('../public/school-ocr/', import.meta.url);
const assets = {
  'worker.min.js': worker,
  'tesseract-core-lstm.wasm.js': requireWorker.resolve(
    'tesseract.js-core/tesseract-core-lstm.wasm.js',
  ),
  'tesseract-core-lstm.wasm': requireWorker.resolve('tesseract.js-core/tesseract-core-lstm.wasm'),
  'eng.traineddata.gz': require.resolve('@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz'),
  'kor.traineddata.gz': require.resolve('@tesseract.js-data/kor/4.0.0_best_int/kor.traineddata.gz'),
  'TESSERACT-LICENSE.md': require.resolve('tesseract.js/LICENSE.md'),
  'TESSERACT-CORE-LICENSE.txt': requireWorker.resolve('tesseract.js-core/LICENSE'),
};

await mkdir(output, { recursive: true });
await Promise.all(
  Object.entries(assets).map(([name, source]) => copyFile(source, new URL(name, output))),
);
