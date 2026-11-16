import type { BackendResult, GenerationBackend, StyleReference } from '../contracts/generation.ts';
import type { LlmUsage } from '../llm/client.ts';

export type GenerationTrace =
  | {
      type: 'call';
      stage: 'draft' | 'solve' | 'critique';
      callCount: number;
      elapsedMs: number;
      model: string | null;
      usage: LlmUsage;
      status: 'ok' | 'error';
    }
  | { type: 'verdict'; questionId: string; verdict: 'pass' | 'fail' | 'review'; attempt: number }
  | {
      type: 'complete';
      callCount: number;
      elapsedMs: number;
      partial: boolean;
      failedSlots: string[];
      verdictCounts: Record<'pass' | 'fail' | 'review', number>;
    };
export type PipelineOptions = {
  styleReferences?: StyleReference[];
  concurrency?: number;
  callBudget?: number;
  deadlineMs?: number;
  repairRounds?: number;
  onTrace?: (trace: GenerationTrace) => void;
};
export const unknownUsage: LlmUsage = {
  promptTokens: null,
  completionTokens: null,
  totalTokens: null,
  costUsd: null,
};
function safeUsage(usage: LlmUsage = unknownUsage): LlmUsage {
  const number = (value: unknown) =>
    typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : null;
  return {
    promptTokens: number(usage.promptTokens),
    completionTokens: number(usage.completionTokens),
    totalTokens: number(usage.totalTokens),
    costUsd: number(usage.costUsd),
  };
}
export function safeModel(model: string | null) {
  return model && /^[a-z0-9][a-z0-9._:/-]{2,100}$/i.test(model) ? model : null;
}
export function createScheduler(
  backend: GenerationBackend,
  count: number,
  options: PipelineOptions,
  signal: AbortSignal,
) {
  const concurrency = Math.max(1, Math.min(20, Math.floor(options.concurrency ?? 6)));
  const budget = Math.max(0, Math.floor(options.callBudget ?? count * 10));
  const controller = new AbortController();
  const combined = AbortSignal.any([signal, controller.signal]);
  const timer = setTimeout(
    () => controller.abort(new Error('DEADLINE')),
    Math.max(1, Math.min(300_000, options.deadlineMs ?? 120_000)),
  );
  let active = 0;
  let calls = 0;
  const queue: (() => void)[] = [];
  const wake = () => queue.splice(0).forEach((resolve) => resolve());
  combined.addEventListener('abort', wake);
  const trace = (value: GenerationTrace) => {
    if (!signal.aborted) {
      try {
        options.onTrace?.(value);
      } catch {
        /* Diagnostics cannot change results. */
      }
    }
  };
  const invoke = async (
    stage: 'draft' | 'solve' | 'critique',
    call: () => Promise<BackendResult>,
  ) => {
    while (active >= concurrency && !combined.aborted)
      await new Promise<void>((resolve) => queue.push(resolve));
    combined.throwIfAborted();
    if (calls >= budget) throw new Error('CALL_BUDGET');
    active++;
    const callCount = ++calls;
    const started = Date.now();
    let result: BackendResult | undefined;
    let remove = () => {};
    try {
      result = await Promise.race([
        call(),
        new Promise<never>((_, reject) => {
          const abort = () => reject(combined.reason);
          combined.addEventListener('abort', abort, { once: true });
          remove = () => combined.removeEventListener('abort', abort);
          if (combined.aborted) abort();
        }),
      ]);
      combined.throwIfAborted();
      result = { ...result, model: safeModel(result.model), usage: safeUsage(result.usage) };
      return result;
    } finally {
      remove();
      active--;
      wake();
      trace({
        type: 'call',
        stage,
        callCount,
        elapsedMs: Date.now() - started,
        model: safeModel(result?.model ?? null),
        usage: safeUsage(result?.usage),
        status: result ? 'ok' : 'error',
      });
    }
  };
  return {
    backend: {
      draft: (input) => invoke('draft', () => backend.draft(input, { signal: combined })),
      solve: (input) => invoke('solve', () => backend.solve(input, { signal: combined })),
      ...(backend.critique
        ? {
            critique: (input) =>
              invoke('critique', () => backend.critique!(input, { signal: combined })),
          }
        : {}),
    } satisfies GenerationBackend,
    trace,
    get callCount() {
      return calls;
    },
    close() {
      clearTimeout(timer);
      controller.abort();
      combined.removeEventListener('abort', wake);
    },
  };
}
