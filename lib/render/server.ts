import { Worker } from 'node:worker_threads';
import { join } from 'node:path';
import { examV2Schema, canExportV2 } from '../domain/exam-v2.ts';
import { defaultLayoutProfile } from './defaults.ts';
import { layoutProfileSchema, type LayoutProfile } from './profile.ts';
import { prepareRenderDocument } from './document.ts';
import type { RenderVariant } from './types.ts';

let active = 0;
export async function renderExamPdf(
  input: unknown,
  variant: RenderVariant,
  profile?: LayoutProfile,
  signal?: AbortSignal,
): Promise<Uint8Array> {
  const exam = examV2Schema.parse(input);
  if (!canExportV2(exam)) throw new Error('REVIEW_REQUIRED');
  const selected = profile
    ? layoutProfileSchema.parse(profile)
    : defaultLayoutProfile(exam.settings);
  const document = prepareRenderDocument(exam, variant, selected);
  if (signal?.aborted) throw new Error('RENDER_ABORTED');
  if (active >= 2) throw new Error('RENDER_BUSY');
  active++;
  try {
    return await new Promise<Uint8Array>((resolve, reject) => {
      let worker: Worker;
      try {
        worker = new Worker(join(process.cwd(), 'lib/render/typst-worker.mjs'), {
          workerData: { document, profile: selected, variant },
        });
      } catch {
        reject(new Error('RENDER_FAILED'));
        return;
      }
      let settled = false;
      const finish = (bytes?: Uint8Array) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        signal?.removeEventListener('abort', abort);
        void worker.terminate().finally(() => {
          if (bytes && bytes.byteLength <= 10_000_000) resolve(bytes);
          else reject(new Error('RENDER_FAILED'));
        });
      };
      const abort = () => finish();
      const timer = setTimeout(() => finish(), 20_000);
      signal?.addEventListener('abort', abort, { once: true });
      if (signal?.aborted) finish();
      worker.once('message', (value: unknown) =>
        finish(value instanceof Uint8Array ? value : undefined),
      );
      worker.once('error', () => finish());
      worker.once('exit', () => finish());
    });
  } finally {
    active--;
  }
}
