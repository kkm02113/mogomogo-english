import type {
  BackendOptions,
  GenerationBackend,
  GenerationEvent,
  GenerationRequest,
  QuestionGenerator,
  RegenerateInput,
} from '../contracts/generation.ts';
import { buildGenerationUnits } from './blueprint.ts';
import { MockBackend, type MockBackendOptions } from './mock/backend.ts';
import { createScheduler, type PipelineOptions } from './scheduler.ts';
import { generateUnit, type UnitResult } from './candidate.ts';
import { finalize } from './finalize.ts';
export type { PipelineOptions, GenerationTrace } from './scheduler.ts';

export class PipelineGenerator implements QuestionGenerator {
  private backend: GenerationBackend;
  private options: PipelineOptions;
  constructor(backend: GenerationBackend, options: PipelineOptions = {}) {
    this.backend = backend;
    this.options = options;
  }
  generate(
    request: GenerationRequest,
    options: BackendOptions = {},
  ): AsyncIterableIterator<GenerationEvent> {
    return this.iterate(request, options);
  }
  private iterate(
    request: GenerationRequest,
    options: BackendOptions,
    repair?: RegenerateInput,
  ): AsyncIterableIterator<GenerationEvent> {
    const controller = new AbortController();
    const signal = options.signal
      ? AbortSignal.any([options.signal, controller.signal])
      : controller.signal;
    const events: GenerationEvent[] = [];
    let wake: (() => void) | undefined;
    let finished = false;
    let work: Promise<void> | undefined;
    const emit = (event: GenerationEvent) => {
      if (!signal.aborted) {
        events.push(event);
        wake?.();
      }
    };
    const abort = () => {
      events.length = 0;
      wake?.();
    };
    signal.addEventListener('abort', abort);
    const start = () => {
      work ??= this.produce(request, signal, emit, repair).finally(() => {
        finished = true;
        wake?.();
        signal.removeEventListener('abort', abort);
      });
    };
    return {
      [Symbol.asyncIterator]() {
        return this;
      },
      async next() {
        start();
        while (!events.length && !finished && !signal.aborted)
          await new Promise<void>((resolve) => {
            wake = resolve;
          });
        if (signal.aborted) {
          await work;
          return { done: true, value: undefined };
        }
        const event = events.shift();
        return event ? { done: false, value: event } : { done: true, value: undefined };
      },
      async return() {
        controller.abort();
        await work;
        signal.removeEventListener('abort', abort);
        return { done: true, value: undefined };
      },
    };
  }
  regenerate(input: RegenerateInput, options: BackendOptions = {}) {
    return this.iterate({ ...input.request, slots: input.unit.slots }, options, input);
  }
  private async produce(
    request: GenerationRequest,
    signal: AbortSignal,
    emit: (event: GenerationEvent) => void,
    repair?: RegenerateInput,
  ) {
    const started = Date.now();
    const scheduler = createScheduler(
      this.backend,
      request.slots.length,
      {
        ...this.options,
        onTrace: (trace) => {
          if (trace.type === 'call')
            emit({ type: 'usage', model: trace.model, usage: trace.usage });
          this.options.onTrace?.(trace);
        },
      },
      signal,
    );
    try {
      const units = buildGenerationUnits(request);
      const results = new Map<string, UnitResult>();
      let pending = units;
      const rounds = Math.max(0, Math.min(2, Math.floor(this.options.repairRounds ?? 1)));
      emit({ type: 'progress', completed: 0, total: request.slots.length });
      for (let attempt = 0; attempt <= rounds && pending.length; attempt++) {
        signal.throwIfAborted();
        const avoidChoices = [
          ...(repair?.avoidChoices ?? []),
          ...[...results.values()].flatMap((r) =>
            r.questions.filter((q) => q.verification?.verdict === 'pass').flatMap((q) => q.choices),
          ),
        ];
        await Promise.allSettled(
          pending.map(async (unit) => {
            try {
              const result = await generateUnit(
                request,
                unit,
                attempt + (repair?.attempt ?? 0),
                avoidChoices,
                scheduler.backend,
                signal,
                scheduler.trace,
                this.options.styleReferences,
              );
              const previous = results.get(unit.id);
              // Keep shared drafts coherent; a shorter repair must not erase valid slots
              // or their associated verification and warnings from the prior attempt.
              if (!previous || result.questions.length >= previous.questions.length)
                results.set(unit.id, result);
            } catch {
              /* Missing drafts are retried by unit; existing drafts remain reviewable. */
            }
            if (!signal.aborted)
              emit({
                type: 'progress',
                completed: [...results.values()].reduce((n, r) => n + r.questions.length, 0),
                total: request.slots.length,
              });
          }),
        );
        pending = units.filter((unit) => !results.has(unit.id) || results.get(unit.id)!.failed);
      }
      signal.throwIfAborted();
      const result = finalize(request, [...results.values()]);
      for (const id of result.failedSlots)
        emit({ type: 'flag', questionId: id, reason: '문항 생성 누락' });
      for (const question of result.exam.questions) emit({ type: 'question', question });
      const verdictCounts = { pass: 0, fail: 0, review: 0 };
      for (const question of result.exam.questions) verdictCounts[question.verification!.verdict]++;
      scheduler.trace({
        type: 'complete',
        callCount: scheduler.callCount,
        elapsedMs: Date.now() - started,
        partial: result.partial,
        failedSlots: result.failedSlots,
        verdictCounts,
      });
      emit({ type: 'done', ...result });
    } catch {
      if (!signal.aborted)
        emit({ type: 'error', message: '문항을 만들지 못했습니다. 다시 시도해 주세요.' });
    } finally {
      scheduler.close();
    }
  }
}
export class MockGenerator extends PipelineGenerator {
  constructor(options: PipelineOptions & MockBackendOptions = {}) {
    super(new MockBackend(options), options);
  }
}
