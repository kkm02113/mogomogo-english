import { z } from 'zod';
import { requireUser } from '@/lib/auth';
import { checkOrigin, readBody, jsonResponse, failure, ApiError } from '@/lib/http';
import { listExams, saveExam, deleteExam } from '@/lib/exam-store';
import { validQuestion, type Exam } from '@/lib/exam';
import { isOfficialEbsiUrl } from '@/lib/generation/official-sources';

const nonempty = z.string().trim().min(1).max(16000);
const question = z.object({
  id: z.string().uuid(),
  type: z.enum(['order', 'grammar', 'topic', 'content', 'bracket', 'writing']),
  prompt: nonempty,
  passage: nonempty,
  choices: z.array(z.string().max(2000)).max(5),
  answer: nonempty,
  explanation: nonempty,
  evidence: nonempty,
  reviewed: z.boolean(),
});
const examSchema = z.object({
  id: z.string().uuid(),
  title: z.string().trim().min(1).max(100),
  passage: z.string().max(12000),
  difficulty: z.enum(['기본', '보통', '심화']),
  createdAt: z.string().datetime(),
  sample: z.boolean(),
  questions: z.array(question).min(1).max(10),
  generation: z
    .object({
      model: z.string().max(120),
      generatedAt: z.string().datetime(),
      references: z
        .array(
          z.object({ documentId: z.string().uuid(), page: z.number().int().positive().nullable() }),
        )
        .max(5),
      webSources: z
        .array(
          z.object({
            title: z.string().trim().min(1).max(180),
            url: z.string().url().refine(isOfficialEbsiUrl),
          }),
        )
        .max(4)
        .optional(),
    })
    .optional(),
  qualityWarnings: z
    .array(
      z.object({
        id: z.string().uuid(),
        questionId: z.string().uuid(),
        reason: z.string().max(1000),
        evidence: z.string().max(3000),
        acknowledgedAt: z.string().datetime().nullable(),
      }),
    )
    .max(50)
    .optional(),
});

export async function GET() {
  try {
    const { client } = await requireUser();
    return jsonResponse({ exams: await listExams(client) });
  } catch (error) {
    return failure(error);
  }
}

export async function POST(request: Request) {
  try {
    const { client } = await requireUser();
    const body = z.object({ exam: examSchema }).parse(await readBody(request));
    const exam = body.exam as Exam;
    if (!exam.questions.every(validQuestion))
      throw new ApiError('문항 형식을 확인한 뒤 저장해 주세요.');
    await saveExam(client, exam);
    return jsonResponse({ saved: true });
  } catch (error) {
    return failure(error);
  }
}

export async function DELETE(request: Request) {
  try {
    checkOrigin(request);
    const { client } = await requireUser();
    const id = z.string().uuid().parse(new URL(request.url).searchParams.get('id'));
    if (!(await deleteExam(client, id))) throw new ApiError('시험지를 찾을 수 없습니다.', 404);
    return jsonResponse({ deleted: true });
  } catch (error) {
    return failure(error);
  }
}
