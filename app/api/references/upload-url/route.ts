import { z } from 'zod';
import { requireUser } from '@/lib/auth';
import { reserveReferenceUpload } from '@/lib/references/store';
import { readBody, jsonResponse, failure, ApiError } from '@/lib/http';

const inputSchema = z.object({
  filename: z.string().min(1).max(180),
  mime: z.string().max(120),
  size: z.number().int().positive(),
});

export async function POST(request: Request) {
  try {
    const { client } = await requireUser();
    const input = inputSchema.parse(await readBody(request));
    const { id, storagePath } = await reserveReferenceUpload(client, input);
    const { data, error } = await client.storage
      .from('teacher-references')
      .createSignedUploadUrl(storagePath);
    if (error || !data?.token) {
      await client.rpc('cancel_reference_upload', { p_id: id });
      throw new ApiError('업로드 권한을 만들지 못했습니다. 다시 시도해 주세요.', 503);
    }
    return jsonResponse({ id, path: storagePath, token: data.token });
  } catch (error) {
    return failure(error);
  }
}
