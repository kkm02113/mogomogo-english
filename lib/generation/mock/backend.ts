import type {
  BackendOptions,
  CritiqueInput,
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
  private answers = new Map<string, { answer: string; choice?: string }>();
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
      (this.options.scenario === 'partial-failure' && input.slots[0]?.number % 2 === 0)
    )
      throw new Error('MOCK_DRAFT_FAILURE');
    const questions = input.slots.map(syntheticQuestion);
    for (const q of questions) {
      const answer = String(q.answer);
      const choice = q.choices[Number(answer) - 1];
      this.answers.set(JSON.stringify([input.request.requestId, q.id]), { answer, choice });
    }
    return { value: questions, model: 'mock/draft', usage: { ...usage } };
  }
  async critique(_input: CritiqueInput, options: BackendOptions): Promise<BackendResult> {
    await this.ready(options.signal);
    if (this.options.scenario === 'all-failure') throw new Error('MOCK_CRITIQUE_FAILURE');
    return { value: { warnings: [] }, model: 'mock/critic', usage: { ...usage } };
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
    else if (input.legacyType === 'bracket') {
      const answer = this.answers.get(JSON.stringify([input.requestId, input.questionId]));
      value = answer ? { kind: 'brackets', text: answer.answer } : { invalid: true };
    } else {
      const answer = this.answers.get(JSON.stringify([input.requestId, input.questionId]));
      const index = answer?.choice === undefined ? -1 : input.choices.indexOf(answer.choice);
      if (index < 0) value = { invalid: true };
      else {
        const chosen =
          this.options.scenario === 'disagreement' && input.attempt === 1
            ? ((index + 1) % input.choices.length) + 1
            : index + 1;
        value = { kind: 'choice', chosen, validOptions: [chosen] };
      }
    }
    return { value, model: 'mock/solver', usage: { ...usage } };
  }
}
