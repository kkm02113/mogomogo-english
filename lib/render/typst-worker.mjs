import { parentPort, workerData } from 'node:worker_threads';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { createTypstCompiler } from '@myriaddreamin/typst.ts/compiler';
import { loadFonts } from '@myriaddreamin/typst.ts/options.init';

try {
  globalThis.fetch = async () => {
    throw new Error('NETWORK_DISABLED');
  };
  const require = createRequire(import.meta.url);
  const base = process.cwd();
  const fontNames = [
    'NanumGothic-Regular.ttf',
    'NanumGothic-Bold.ttf',
    'NanumMyeongjo-Regular.ttf',
    'NanumMyeongjo-Bold.ttf',
    'NotoSansSymbols.ttf',
  ];
  const fonts = await Promise.all(
    fontNames.map(async (name) => new Uint8Array(await readFile(join(base, 'public/fonts', name)))),
  );
  const wasm = new Uint8Array(
    await readFile(require.resolve('@myriaddreamin/typst-ts-web-compiler/wasm')),
  );
  const templates = ['main.typ', 'school-layout.typ'];
  const sources = await Promise.all(
    templates.map((name) => readFile(join(base, 'lib/render/templates', name), 'utf8')),
  );
  const compiler = createTypstCompiler();
  await compiler.init({
    getModule: () => ({ module_or_path: wasm }),
    beforeBuild: [loadFonts(fonts, { assets: false })],
  });
  for (const [index, name] of templates.entries()) compiler.addSource('/' + name, sources[index]);
  compiler.mapShadow('/input.json', new TextEncoder().encode(JSON.stringify(workerData)));
  const result = await compiler.runWithWorld({ mainFilePath: '/main.typ' }, async (world) => {
    try {
      return await world.pdf();
    } catch {
      return null;
    }
  });
  parentPort.postMessage(result?.result instanceof Uint8Array ? result.result : null);
} catch {
  parentPort.postMessage(null);
}
