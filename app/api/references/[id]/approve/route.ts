import { z } from 'zod';
import { requireUser } from '@/lib/auth';
import { prepareApproval } from '@/lib/references/workflow';
import { readBody, jsonResponse, failure, ApiError } from '@/lib/http';

const bodySchema = z.object({
  rightsConfirmed: z.boolean(),
  questionTypes: z.array(z.string()).max(6),
  paragraphs: z
    .array(
      z.object({ ordinal: z.number().int(), page: z.number().int().nullable(), text: z.string() }),
    )
    .max(200),
});

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { client } = await requireUser();
    const id = z
      .string()
      .uuid()
      .parse((await params).id);
    const input = prepareApproval(bodySchema.parse(await readBody(request, 800_000)));
    const { data, error } = await client.rpc('approve_reference_document', {
      p_id: id,
      p_paragraphs: input.paragraphs,
      p_types: input.questionTypes,
    });
    if (error || !data)
      throw new ApiError('자료를 승인하지 못했습니다. 추출과 문단 내용을 다시 확인해 주세요.', 400);
    return jsonResponse({ approved: true });
  } catch (error) {
    return failure(error);
  }
}
