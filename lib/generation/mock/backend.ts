import type {
  BackendOptions,
  BackendResult,
  DraftInput,
  GenerationBackend,
  SolverInput,
} from '../../contracts/generation.ts';
import { syntheticQuestion } from './fixtures.ts';

export type MockScenario =
  | 'pass'
  | 'disagreement'
  | 'malformed'
  | 'partial-failure'
  | 'all-failure';
export type MockBackendOptions = { scenario?: MockScenario; delayMs?: number };
const usage = { promptTokens: 0, completionTokens: 0, totalTokens: 0, costUsd: 0 };

export class MockBackend implements GenerationBackend {
  private answers = new Map<string, string | number>();
  private options: MockBackendOptions;
  constructor(options: MockBackendOptions = {}) {
    this.options = options;
  }
  private async ready(signal?: AbortSignal) {
    signal?.throwIfAborted();
    if (this.options.delayMs)
      await new Promise<void>((resolve, reject) => {
        const timer = setTimeout(() => {
          signal?.removeEventListener('abort', abort);
          resolve();
        }, this.options.delayMs);
        const abort = () => {
          clearTimeout(timer);
          reject(signal?.reason);
        };
        signal?.addEventListener('abort', abort, { once: true });
        if (signal?.aborted) abort();
      });
    signal?.throwIfAborted();
  }
  async draft(input: DraftInput, options: BackendOptions): Promise<BackendResult> {
    await this.ready(options.signal);
    if (
      this.options.scenario === 'all-failure' ||
      (this.options.scenario === 'partial-failure' && input.attempt === 0)
    )
      throw new Error('MOCK_DRAFT_FAILURE');
    const questions = input.slots.map(syntheticQuestion);
    for (const q of questions) this.answers.set(q.id, q.answer);
    return { value: questions, model: 'mock/draft', usage: { ...usage } };
  }
  async solve(input: SolverInput, options: BackendOptions): Promise<BackendResult> {
    await this.ready(options.signal);
    if (
      this.options.scenario === 'all-failure' ||
      (this.options.scenario === 'partial-failure' && input.attempt === 0)
    )
      throw new Error('MOCK_SOLVE_FAILURE');
    let value: unknown;
    if (this.options.scenario === 'malformed') value = { invalid: true };
    else if (input.legacyType === 'bracket')
      value = { kind: 'brackets', text: String(this.answers.get(input.questionId) ?? '') };
    else {
      const chosen =
        this.options.scenario === 'disagreement' && input.attempt === 1
          ? 2
          : Number(this.answers.get(input.questionId) ?? 1);
      value = { kind: 'choice', chosen, validOptions: [chosen] };
    }
    return { value, model: 'mock/solver', usage: { ...usage } };
  }
}
