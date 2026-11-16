import type { SupabaseClient } from '@supabase/supabase-js';
import { readBody, jsonResponse, failure, ApiError } from '../http.ts';
import type { ReferenceHit } from '../references/types';
import type { GenerationBackend } from '../contracts/generation.ts';
import { toExamView } from '../domain/exam-view.ts';
import { examV2Schema } from '../domain/exam-v2.ts';
import { MockGenerator, PipelineGenerator, type PipelineOptions } from './pipeline.ts';
import { parseGenerationInput } from './api-input.ts';

type Dependencies = {
  authenticate: () => Promise<{ client: SupabaseClient; userId: string }>;
  getSettings: () => { keyPresent?: boolean; model?: string; dailyLimit: number };
  getContext: (
    client: SupabaseClient,
    userId: string,
    passage: string,
    types: string[],
  ) => Promise<ReferenceHit[]>;
  reserveAttempt: (client: SupabaseClient, limit: number) => Promise<void>;
  backend?: GenerationBackend;
  pipelineOptions?: PipelineOptions;
};
export function createGenerationHandler(deps: Dependencies) {
  return async function POST(httpRequest: Request) {
    try {
      const { client, userId } = await deps.authenticate();
      const { dailyLimit } = deps.getSettings();
      const { request, canonical, webSources } = parseGenerationInput(await readBody(httpRequest));
      const source = request.passages
        .map((p) => p.segments.map((s) => s.text).join(''))
        .join('\n\n');
      const types = [...new Set(request.slots.map((s) => s.legacyType ?? s.typeId))];
      const references = (await deps.getContext(client, userId, source, types)).slice(0, 5);
      await deps.reserveAttempt(client, dailyLimit);
      const options = {
        ...deps.pipelineOptions,
        styleReferences: references.map((hit) => ({
          documentId: hit.documentId,
          page: hit.page,
          excerpt: hit.text.slice(0, 2500),
        })),
      };
      const generator = deps.backend
        ? new PipelineGenerator(deps.backend, options)
        : new MockGenerator(options);
      for await (const event of generator.generate(request, { signal: httpRequest.signal })) {
        if (event.type === 'error') throw new ApiError(event.message, 502);
        if (event.type !== 'done') continue;
        const exam = examV2Schema.parse({
          ...event.exam,
          generation: {
            ...event.exam.generation!,
            references: references.map((hit) => ({ documentId: hit.documentId, page: hit.page })),
            webSources,
          },
        });
        return jsonResponse({
          exam: canonical ? exam : toExamView(exam),
          partial: event.partial,
          failedSlots: event.failedSlots,
        });
      }
      throw new ApiError('생성 요청이 취소되었습니다.', 499);
    } catch (error) {
      return failure(error);
    }
  };
}
