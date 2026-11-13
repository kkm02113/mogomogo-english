// Inspect Next's actual route trace; this does not invoke Vercel or deploy anything.
import { readFile, stat, realpath } from 'node:fs/promises';
import { dirname, resolve, relative } from 'node:path';

const root = resolve('.');
const trace = resolve('.next/server/app/api/render/route.js.nft.json');
const manifest = JSON.parse(await readFile(trace, 'utf8'));
const paths = [
  ...new Set([
    trace,
    trace.replace(/\.nft\.json$/, ''),
    ...manifest.files.map((file) => resolve(dirname(trace), file)),
  ]),
];
const required = [
  'lib/render/typst-worker.mjs',
  'public/fonts/NanumGothic-Regular.ttf',
  'public/fonts/NanumGothic-Bold.ttf',
  'public/fonts/NanumMyeongjo-Regular.ttf',
  'public/fonts/NanumMyeongjo-Bold.ttf',
  'public/fonts/NotoSansSymbols.ttf',
  'node_modules/@myriaddreamin/typst.ts/dist/esm/compiler.mjs',
  'node_modules/@myriaddreamin/typst.ts/dist/esm/options.init.mjs',
  'node_modules/@myriaddreamin/typst.ts/package.json',
  'node_modules/@myriaddreamin/typst-ts-web-compiler/pkg/typst_ts_web_compiler_bg.wasm',
  'node_modules/@myriaddreamin/typst-ts-web-compiler/pkg/wasm-pack-shim.mjs',
  'node_modules/@myriaddreamin/typst-ts-web-compiler/package.json',
];
const relativePaths = paths.map((path) => relative(root, path).replaceAll('\\', '/'));
for (const file of required) {
  if (!relativePaths.includes(file)) throw new Error(`Render trace is missing ${file}`);
}
if (
  !relativePaths.some((path) => path.startsWith('lib/render/templates/') && path.endsWith('.typ'))
)
  throw new Error('Render trace has no trusted template.');
const uniqueFiles = new Map();
for (const path of paths) {
  const actual = await realpath(path);
  const info = await stat(actual);
  if (info.isFile()) uniqueFiles.set(actual, info.size);
}
const bytes = [...uniqueFiles.values()].reduce((sum, size) => sum + size, 0);
const limit = 250_000_000;
if (bytes >= limit) throw new Error('Render route trace exceeds the base function size limit.');
console.log(
  JSON.stringify(
    {
      node: process.version,
      platform: process.platform,
      files: uniqueFiles.size,
      uncompressedBytes: bytes,
      limitBytes: limit,
      workerAndFontsVerified: true,
      deployed: false,
    },
    null,
    2,
  ),
);
