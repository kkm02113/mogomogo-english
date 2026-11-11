import { z } from 'zod';
import type { SupabaseClient } from '@supabase/supabase-js';
import { parseQuestions, type Exam, type QualityWarning } from '../exam.ts';
import { readBody, jsonResponse, failure, ApiError } from '../http.ts';
import type { ReferenceHit } from '../references/types';
import { buildGenerationMessages, type ChatMessage } from './prompt.ts';
import { isOfficialEbsiUrl } from './official-sources.ts';

const schema = z.object({
  passage: z.string().trim().min(100).max(12000),
  title: z.string().trim().max(100).default(''),
  types: z
    .array(z.enum(['order', 'grammar', 'topic', 'content', 'bracket', 'writing']))
    .min(1)
    .max(6),
  difficulty: z.enum(['기본', '보통', '심화']),
  count: z.union([z.literal(3), z.literal(5), z.literal(10)]),
  webSources: z
    .array(
      z.object({
        title: z.string().trim().min(1).max(180),
        url: z.string().url().refine(isOfficialEbsiUrl),
      }),
    )
    .max(4)
    .default([]),
});

type Dependencies = {
  authenticate: () => Promise<{ client: SupabaseClient; userId: string }>;
  getSettings: () => { keyPresent: boolean; model?: string; dailyLimit: number };
  getContext: (
    client: SupabaseClient,
    userId: string,
    passage: string,
    types: string[],
  ) => Promise<ReferenceHit[]>;
  reserveAttempt: (client: SupabaseClient, limit: number) => Promise<void>;
  callModel: (messages: ChatMessage[], model: string) => Promise<string>;
  critique: (
    exam: Exam,
    source: string,
    provider: (messages: ChatMessage[]) => Promise<string>,
  ) => Promise<QualityWarning[]>;
};

export function createGenerationHandler(deps: Dependencies) {
  return async function POST(request: Request) {
    let phase = 'authentication';
    try {
      const { client, userId } = await deps.authenticate();
      const { keyPresent, model, dailyLimit } = deps.getSettings();
      if (!keyPresent || !model)
        throw new ApiError('AI 키와 모델 연결 전입니다. 예시 시험지를 이용해 주세요.', 503);
      const input = schema.parse(await readBody(request));
      const types = [...new Set(input.types)];
      if (types.length > input.count || input.passage.split(/\s+/).length < 50)
        throw new ApiError('50단어 이상의 지문과 문항 수 이하의 유형을 선택해 주세요.');
      phase = 'references';
      const references = await deps.getContext(client, userId, input.passage, types);
      phase = 'quota';
      await deps.reserveAttempt(client, dailyLimit);
      const batchSizes = input.count === 10 ? [3, 3, 2, 2] : input.count === 5 ? [3, 2] : [3];
      const questions: Exam['questions'] = [];
      let typeCursor = 0;
      for (const [batchIndex, batchSize] of batchSizes.entries()) {
        const freshTypes = types.slice(typeCursor, typeCursor + batchSize);
        typeCursor += freshTypes.length;
        const batchTypes = freshTypes.length
          ? freshTypes
          : types.slice(0, Math.min(batchSize, types.length));
        const batchMessages = buildGenerationMessages({
          ...input,
          count: batchSize,
          types: batchTypes,
          references,
        });
        let batchQuestions: Exam['questions'] | undefined;
        for (let attempt = 0; attempt < 2; attempt++) {
          try {
            phase = `draft-provider-${batchIndex + 1}-${attempt + 1}`;
            const retryMessages = attempt
              ? [
                  ...batchMessages,
                  {
                    role: 'system' as const,
                    content:
                      'The previous draft did not pass the required JSON structure or question format. Regenerate the entire requested set. Check the exact count, each requested type, five distinct choices for objective items, and a single answer before responding.',
                  },
                ]
              : batchMessages;
            const content = await deps.callModel(retryMessages, model);
            phase = `draft-validation-${batchIndex + 1}-${attempt + 1}`;
            batchQuestions = parseQuestions(content, batchSize, batchTypes);
            break;
          } catch (error) {
            const generationError =
              error instanceof ApiError ? error : new ApiError((error as Error).message, 502);
            if (attempt || generationError.status !== 502) throw generationError;
          }
        }
        if (!batchQuestions)
          throw new ApiError('문항을 만들지 못했습니다. 다시 시도해 주세요.', 502);
        questions.push(...batchQuestions);
      }
      const generatedAt = new Date().toISOString();
      const exam: Exam = {
        id: crypto.randomUUID(),
        title: input.title || '고2 영어 독해 연습',
        passage: input.passage,
        difficulty: input.difficulty,
        questions,
        createdAt: generatedAt,
        sample: false,
        generation: {
          model,
          generatedAt,
          references: references.map((hit) => ({ documentId: hit.documentId, page: hit.page })),
          webSources: input.webSources,
        },
      };
      phase = 'critique';
      exam.qualityWarnings = await deps.critique(exam, input.passage, (messages) =>
        deps.callModel(messages, model),
      );
      return jsonResponse({ exam });
    } catch (error) {
      if (error instanceof ApiError && error.status >= 500)
        console.error('Generation phase failed:', phase, error.message);
      return failure(error);
    }
  };
}
