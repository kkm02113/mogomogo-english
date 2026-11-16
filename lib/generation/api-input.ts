import { z } from 'zod';
import { defaultExamSettings } from '../domain/exam-v2.ts';
import { parseLegacySegments } from '../domain/legacy-segments.ts';
import { ApiError } from '../http.ts';
import { isOfficialEbsiUrl } from './official-sources.ts';
import { buildGenerationUnits, generationRequestSchema } from './blueprint.ts';
import type { GenerationRequest } from '../contracts/generation.ts';
const legacySchema = z
  .object({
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
  })
  .strict();
export function parseGenerationInput(raw: unknown) {
  let request: GenerationRequest;
  const canonical = !!raw && typeof raw === 'object' && 'schemaVersion' in raw;
  let webSources: { title: string; url: string }[] = [];
  if (canonical) {
    const { schemaVersion: version, ...input } = z
      .object({ schemaVersion: z.literal(2) })
      .passthrough()
      .parse(raw);
    void version;
    request = generationRequestSchema.parse(input) as GenerationRequest;
  } else {
    const input = legacySchema.parse(raw);
    const types = [...new Set(input.types)];
    if (types.length > input.count || input.passage.split(/\s+/).length < 50)
      throw new ApiError('50단어 이상의 지문과 문항 수 이하의 유형을 선택해 주세요.');
    webSources = input.webSources;
    request = {
      requestId: crypto.randomUUID(),
      title: input.title || '고2 영어 독해 연습',
      difficulty: input.difficulty,
      settings: { ...defaultExamSettings, startNumber: 1 },
      passages: [
        {
          id: 'teacher-source',
          segments: parseLegacySegments(input.passage),
          provenance: { origin: 'teacher' },
        },
      ],
      slots: Array.from({ length: input.count }, (_, i) => ({
        id: crypto.randomUUID(),
        typeId: 'legacy',
        legacyType: types[i % types.length],
        passageId: 'teacher-source',
        number: i + 1,
        points: 2,
      })),
    };
  }
  try {
    buildGenerationUnits(request);
  } catch {
    throw new ApiError('생성 청사진을 확인해 주세요.');
  }
  return { request, canonical, webSources };
}
