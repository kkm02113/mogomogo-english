import { z } from 'zod';
import { requireUser } from '@/lib/auth';
import { parseQuestions, type Exam } from '@/lib/exam';
import { getGenerationContext } from '@/lib/generation/context';
import { buildGenerationMessages } from '@/lib/generation/prompt';
import { generateQuestions, reserveGenerationAttempt } from '@/lib/generation/provider';
import { critiqueExam } from '@/lib/generation/quality';
import { readBody, jsonResponse, failure, ApiError } from '@/lib/http';

const schema = z.object({
  passage: z.string().trim().min(100).max(12000), title: z.string().trim().max(100).default(''),
  types: z.array(z.enum(['order','grammar','topic','content','bracket','writing'])).min(1).max(6),
  difficulty: z.enum(['기본','보통','심화']), count: z.union([z.literal(3),z.literal(5),z.literal(10)]),
});

export async function POST(request: Request) {
  try {
    const { client, userId } = await requireUser();
    const model = process.env.OPENROUTER_MODEL;
    if (!process.env.OPENROUTER_API_KEY || !model) throw new ApiError('AI 키와 모델 연결 전입니다. 예시 시험지를 이용해 주세요.', 503);
    const input = schema.parse(await readBody(request));
    const types = [...new Set(input.types)];
    if (types.length > input.count || input.passage.split(/\s+/).length < 50) throw new ApiError('50단어 이상의 지문과 문항 수 이하의 유형을 선택해 주세요.');
    const references = await getGenerationContext(client, userId, input.passage, types);
    const messages = buildGenerationMessages({ ...input, types, references });
    await reserveGenerationAttempt(client, Number(process.env.DAILY_GENERATION_LIMIT || 30));
    const content = await generateQuestions(messages, model);
    let questions;
    try { questions = parseQuestions(content, input.count, types); }
    catch (error) { throw new ApiError((error as Error).message, 502); }
    const generatedAt = new Date().toISOString();
    const exam: Exam = {
      id: crypto.randomUUID(), title: input.title || '고2 영어 독해 연습', passage: input.passage,
      difficulty: input.difficulty, questions, createdAt: generatedAt, sample: false,
      generation: { model, generatedAt, references: references.map(hit => ({ documentId: hit.documentId, page: hit.page })) },
    };
    exam.qualityWarnings = await critiqueExam(exam, input.passage, messages => generateQuestions(messages, model));
    return jsonResponse({ exam });
  } catch (error) { return failure(error); }
}
