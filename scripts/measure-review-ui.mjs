import { createRequire } from 'node:module';
import { readFile, readdir, mkdir, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { resolve, dirname, extname } from 'node:path';
import { fileURLToPath } from 'node:url';
import os from 'node:os';
import { chromium } from '@playwright/test';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const output = resolve(root, 'outputs/w7-review-print/benchmark');
const require = createRequire(import.meta.url);
const { webpack } = require('next/dist/compiled/webpack/webpack.js');
await mkdir(output, { recursive: true });
await new Promise((accept, reject) => {
  const compiler = webpack({
    mode: 'production',
    optimization: { minimize: false },
    target: 'web',
    context: root,
    entry: resolve(root, 'tests/fixtures/review-benchmark.tsx'),
    output: { path: output, filename: 'benchmark.js' },
    resolve: { extensions: ['.tsx', '.ts', '.js'], alias: { '@': root } },
    module: {
      rules: [
        {
          test: /\.tsx?$/,
          exclude: /node_modules/,
          use: resolve(root, 'scripts/helpers/benchmark-typescript-loader.mjs'),
        },
      ],
    },
  });
  compiler.run((error, stats) =>
    compiler.close(() => {
      if (error || stats?.hasErrors())
        reject(error || new Error(stats.toString({ all: false, errors: true })));
      else accept();
    }),
  );
});
const css = (await readdir(resolve(root, '.next/static/css'))).filter((name) =>
  name.endsWith('.css'),
);
const html = `<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">${css.map((name) => `<link rel="stylesheet" href="/static/css/${name}">`).join('')}</head><body><div id="root"></div><script src="/benchmark.js"></script></body></html>`;
const server = createServer(async (request, response) => {
  try {
    const path = new URL(request.url, 'http://localhost').pathname;
    if (path === '/') {
      response.setHeader('content-type', 'text/html; charset=utf-8');
      response.end(html);
      return;
    }
    const file =
      path === '/benchmark.js'
        ? resolve(output, 'benchmark.js')
        : resolve(root, '.next', '.' + path);
    if (
      path !== '/benchmark.js' &&
      (!path.startsWith('/static/') || !file.startsWith(resolve(root, '.next/static') + '/'))
    )
      throw new Error('not found');
    const types = { '.css': 'text/css', '.js': 'application/javascript', '.woff2': 'font/woff2' };
    response.setHeader('content-type', types[extname(file)] || 'application/octet-stream');
    response.end(await readFile(file));
  } catch {
    response.writeHead(404);
    response.end();
  }
});
await new Promise((accept) => server.listen(0, '127.0.0.1', accept));
const browser = await chromium.launch();
const results = [];
try {
  for (const width of [390, 1366]) {
    const page = await browser.newPage({ viewport: { width, height: width === 390 ? 844 : 768 } });
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.goto(`http://127.0.0.1:${server.address().port}`);
    await page.locator('[data-review-current]').waitFor();
    await page.evaluate(() => document.fonts.ready);
    const samples = { filter: [], navigation: [] };
    for (const kind of ['filter', 'navigation']) {
      for (let i = 0; i < 23; i++) {
        const target =
          kind === 'filter' ? 'select[aria-label="검토 상태"]' : 'select[aria-label="문항 이동"]';
        const value =
          kind === 'filter'
            ? i % 2 === 0
              ? 'modified'
              : 'all'
            : `00000000-0000-4000-8000-${String(i % 2 === 0 ? 2 : 1).padStart(12, '0')}`;
        await page.evaluate(
          ({ target, value, kind }) => {
            window.measurement = null;
            const field = document.querySelector(target);
            field.addEventListener(
              'change',
              () => {
                const start = performance.now();
                const observer = new MutationObserver(() => {
                  const committed =
                    kind === 'filter'
                      ? document
                          .querySelector('.review-filter-count')
                          ?.textContent?.includes(
                            value === 'modified' ? '조건 30문항' : '조건 150문항',
                          )
                      : document
                          .querySelector('[data-review-current]')
                          ?.getAttribute('data-review-current') === value;
                  if (!committed) return;
                  observer.disconnect();
                  requestAnimationFrame(() =>
                    requestAnimationFrame(() => {
                      window.measurement = performance.now() - start;
                    }),
                  );
                });
                observer.observe(document.querySelector('.review-workbench'), {
                  subtree: true,
                  childList: true,
                  attributes: true,
                  characterData: true,
                });
              },
              { once: true, capture: true },
            );
          },
          { target, value, kind },
        );
        await page.locator(target).selectOption(value);
        await page.waitForFunction(() => typeof window.measurement === 'number');
        if (i >= 3) samples[kind].push(await page.evaluate(() => window.measurement));
      }
      if (kind === 'filter')
        await page.getByLabel('검토 상태', { exact: true }).selectOption('all');
    }
    if (errors.length) throw new Error(errors.join('\n'));
    if ((await page.locator('.question-card').count()) !== 1)
      throw new Error('Expected one mounted question');
    const summarize = (values) => {
      const sorted = [...values].sort((a, b) => a - b);
      return {
        n: sorted.length,
        p50: sorted[Math.ceil(sorted.length * 0.5) - 1],
        p95: sorted[Math.ceil(sorted.length * 0.95) - 1],
        max: sorted.at(-1),
        samples: values,
      };
    };
    results.push({
      width,
      filter: summarize(samples.filter),
      navigation: summarize(samples.navigation),
    });
    await page.close();
  }
  const report = {
    measuredAt: new Date().toISOString(),
    scope:
      'Actual ReviewWorkbench; standalone synthetic 150-item UI only, no storage/API/export; 60-question domain unchanged',
    method:
      'capture change event -> committed DOM MutationObserver -> two requestAnimationFrame callbacks; three warmups, 20 measurements per operation/viewport; production React, bundle minification disabled (Next bundled minimizer unavailable); no CPU throttling',
    environment: {
      node: process.version,
      browser: browser.version(),
      platform: process.platform,
      arch: process.arch,
      cpu: os.cpus()[0].model,
    },
    targetMs: 200,
    results,
  };
  await writeFile(resolve(output, 'measurements.json'), JSON.stringify(report, null, 2) + '\n');
  console.log(JSON.stringify(report, (key, value) => (key === 'samples' ? undefined : value), 2));
  if (results.some((row) => row.filter.max > 200 || row.navigation.max > 200)) process.exitCode = 1;
} finally {
  await browser.close();
  await new Promise((accept) => server.close(accept));
}
