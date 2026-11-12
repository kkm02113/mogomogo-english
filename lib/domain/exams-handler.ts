import { z } from 'zod';
import type { SupabaseClient } from '@supabase/supabase-js';
import { checkOrigin, readBody, jsonResponse, failure, ApiError } from '../http.ts';
import { listExams, saveExam, deleteExam } from '../exam-store.ts';
import { examV2Schema } from './exam-v2.ts';
import { legacyExamSchema } from './exam-v1-schema.ts';
import { toExamV2 } from './legacy.ts';

const saveBodySchema = z
  .object({
    exam: z.union([examV2Schema, legacyExamSchema]).transform(toExamV2),
  })
  .strict();
type Dependencies = { requireUser: () => Promise<{ client: SupabaseClient }> };

export function createExamHandlers({ requireUser }: Dependencies) {
  return {
    async GET() {
      try {
        const { client } = await requireUser();
        return jsonResponse({ exams: await listExams(client) });
      } catch (error) {
        return failure(error);
      }
    },
    async POST(request: Request) {
      try {
        const { client } = await requireUser();
        const { exam } = saveBodySchema.parse(await readBody(request, 2_000_000));
        await saveExam(client, exam);
        return jsonResponse({ saved: true });
      } catch (error) {
        return failure(error);
      }
    },
    async DELETE(request: Request) {
      try {
        checkOrigin(request);
        const { client } = await requireUser();
        const id = z.string().uuid().parse(new URL(request.url).searchParams.get('id'));
        if (!(await deleteExam(client, id))) throw new ApiError('시험지를 찾을 수 없습니다.', 404);
        return jsonResponse({ deleted: true });
      } catch (error) {
        return failure(error);
      }
    },
  };
}
