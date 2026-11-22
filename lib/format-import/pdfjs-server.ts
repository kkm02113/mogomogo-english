import { dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';

function resolvePdfJs(path: string): string {
  const moduleApi = process.getBuiltinModule('node:module');
  return moduleApi.createRequire(join(process.cwd(), 'package.json')).resolve('pdfjs-dist/' + path);
}

export function loadServerPdfJs(): Promise<typeof import('pdfjs-dist/legacy/build/pdf.mjs')> {
  // PDF.js loads its worker relative to its own file. Keep this import in Node.
  const source = pathToFileURL(resolvePdfJs('legacy/build/pdf.mjs')).href;
  return import(/* webpackIgnore: true */ source);
}

export function serverPdfWasmUrl() {
  return dirname(resolvePdfJs('wasm/jbig2.wasm')) + '/';
}
