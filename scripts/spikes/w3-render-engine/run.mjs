// Local spike only. No application entry point imports this module.
import { readFile, writeFile, mkdir, stat } from 'node:fs/promises';
import { createServer } from 'node:http';
import { resolve, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { performance } from 'node:perf_hooks';
import { parseArgs } from 'node:util';
import { createHash } from 'node:crypto';
import { chromium } from 'playwright';
import { PDFDocument } from 'pdf-lib';
import { fixtures, profile } from './fixtures.mjs';
import { documentFor } from './document.mjs';
import { renderHtml } from './html.mjs';
import { renderPdfLib } from './pdf-lib.mjs';
import { typstSource } from './typst.mjs';

const { values } = parseArgs({
  options: {
    out: { type: 'string', default: 'outputs/w3-render-engine' },
    'typst-root': { type: 'string' },
  },
});
if (!values['typst-root'])
  throw new Error('Pass --typst-root pointing to the temporary, pinned comparison tool directory.');
const out = resolve(values.out),
  tools = resolve(values['typst-root']);
await mkdir(out, { recursive: true });
const font = new Uint8Array(await readFile('public/fonts/NanumGothic-Regular.ttf'));
const symbols = new Uint8Array(await readFile(join(tools, 'NotoSansSymbols.ttf')));
for (const [name, bytes, expected] of [
  ['NanumGothic', font, '76f45ef4a6bcff344c837c95a7dcc26e017e38b5846d5ae0cdcb5b86be2e2d31'],
  [
    'Noto Sans Symbols',
    symbols,
    'f7e7e04b4a24b6c78893d50cbfd2b2f6cae49617ab047bfef668d252adb128f7',
  ],
]) {
  if (createHash('sha256').update(bytes).digest('hex') !== expected)
    throw new Error(`${name}: font hash differs from the recorded comparison input.`);
}
await writeFile(join(out, 'font.ttf'), font);
await writeFile(join(out, 'symbols.ttf'), symbols);
const data = fixtures().map((fixture) => ({ ...fixture, document: documentFor(fixture.exam) }));
const rows = [];
for (const f of data) {
  await writeFile(join(out, `${f.key}.json`), JSON.stringify(f.exam, null, 2));
  await writeFile(join(out, `${f.key}.document.json`), JSON.stringify(f.document, null, 2));
  await writeFile(join(out, `${f.key}.html`), renderHtml(f.document, profile));
}
async function measure(engine, fixture, render) {
  const timings = [];
  let bytes;
  for (let i = 0; i < 3; i++) {
    const start = performance.now();
    bytes = await render();
    timings.push(Math.round((performance.now() - start) * 10) / 10);
  }
  if (Buffer.from(bytes.slice(0, 5)).toString() !== '%PDF-')
    throw new Error(`${engine}: not a PDF`);
  await writeFile(join(out, `${engine}-${fixture.key}.pdf`), bytes);
  const pdf = await PDFDocument.load(bytes);
  rows.push({
    engine,
    fixture: fixture.key,
    pages: pdf.getPageCount(),
    bytes: bytes.length,
    firstMs: timings[0],
    warmMs: timings.slice(1),
    rssMiB: Math.round(process.memoryUsage().rss / 1048576),
  });
  console.log(JSON.stringify(rows.at(-1)));
}
for (const f of data)
  await measure('pdf-lib', f, () => renderPdfLib(f.document, profile, font, symbols));

const server = createServer(async (req, res) => {
  const key = req.url?.slice(1);
  try {
    if (key === 'font.ttf' || key === 'symbols.ttf') {
      res.setHeader('Content-Type', 'font/ttf');
      res.end(key === 'font.ttf' ? font : symbols);
      return;
    }
    if (!data.some((f) => `${f.key}.html` === key)) {
      res.writeHead(404).end();
      return;
    }
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.end(await readFile(join(out, key)));
  } catch {
    res.writeHead(500).end();
  }
});
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const browserStart = performance.now();
const browser = await chromium.launch();
const browserInitMs = Math.round(performance.now() - browserStart);
const browserVersion = browser.version();
try {
  for (const f of data) {
    await measure('chromium', f, async () => {
      const page = await browser.newPage();
      try {
        await page.route('**/*', (route) =>
          new URL(route.request().url()).hostname === '127.0.0.1'
            ? route.continue()
            : route.abort(),
        );
        await page.goto(`http://127.0.0.1:${server.address().port}/${f.key}.html`);
        await page.evaluate(() => document.fonts.ready);
        return await page.pdf({ preferCSSPageSize: true, printBackground: true });
      } finally {
        await page.close();
      }
    });
  }
} finally {
  await browser.close();
  await new Promise((resolve) => server.close(resolve));
}

const compilerStart = performance.now();
const base = join(tools, 'node_modules/@myriaddreamin');
const { createTypstCompiler } = await import(
  pathToFileURL(join(base, 'typst.ts/dist/esm/compiler.mjs'))
);
const { loadFonts } = await import(pathToFileURL(join(base, 'typst.ts/dist/esm/options.init.mjs')));
const wasmPath = join(base, 'typst-ts-web-compiler/pkg/typst_ts_web_compiler_bg.wasm');
const wasm = new Uint8Array(await readFile(wasmPath));
const cc = createTypstCompiler();
const originalFetch = globalThis.fetch;
globalThis.fetch = async () => {
  throw new Error('External fetch forbidden in the comparison compiler.');
};
try {
  await cc.init({
    getModule: () => wasm,
    beforeBuild: [loadFonts([font, symbols], { assets: false })],
  });
  const compilerInitMs = Math.round(performance.now() - compilerStart);
  for (const f of data) {
    const source = typstSource(f.document, profile);
    await writeFile(join(out, `${f.key}.typ`), source);
    cc.addSource('/main.typ', source);
    cc.mapShadow('/document.json', new TextEncoder().encode(JSON.stringify(f.document)));
    await measure('typst-wasm', f, async () => {
      const result = await cc.runWithWorld({ mainFilePath: '/main.typ' }, (world) => world.pdf());
      if (!result.result) throw new Error(JSON.stringify(result.diagnostics));
      return result.result;
    });
  }
  await writeFile(
    join(out, 'metrics.json'),
    JSON.stringify(
      {
        version: 1,
        measuredAt: new Date().toISOString(),
        environment: { node: process.version, platform: process.platform, arch: process.arch },
        samplesPerFixture: 3,
        profile,
        browserInitMs,
        compilerInitMs,
        browserVersion,
        compilerPackageVersion: JSON.parse(
          await readFile(join(base, 'typst.ts/package.json'), 'utf8'),
        ).version,
        fontHashes: {
          nanum: createHash('sha256').update(font).digest('hex'),
          symbols: createHash('sha256').update(symbols).digest('hex'),
        },
        inputHashes: Object.fromEntries(
          data.map((f) => [
            f.key,
            createHash('sha256').update(JSON.stringify(f.document)).digest('hex'),
          ]),
        ),
        wasmBytes: (await stat(wasmPath)).size,
        rows,
      },
      null,
      2,
    ),
  );
} finally {
  globalThis.fetch = originalFetch;
}
