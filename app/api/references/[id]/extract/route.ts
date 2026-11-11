import { z } from 'zod';
import { requireUser } from '@/lib/auth';
import { detectReferenceFormat, extractReference } from '@/lib/references/extract';
import { imageFormats, MAX_PHOTO_BYTES, MAX_REFERENCE_BYTES } from '@/lib/references/store';
import { reserveGenerationAttempt } from '@/lib/generation/provider';
import { checkOrigin, jsonResponse, failure, ApiError } from '@/lib/http';

export const runtime = 'nodejs';

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    checkOrigin(request);
    const { client, userId } = await requireUser();
    const id = z
      .string()
      .uuid()
      .parse((await params).id);
    const { data: document, error } = await client
      .from('reference_documents')
      .select('filename,size,storage_path,status')
      .eq('id', id)
      .eq('user_id', userId)
      .maybeSingle();
    if (error || !document || !['pending', 'failed', 'extracted'].includes(document.status))
      throw new ApiError('추출할 자료를 찾지 못했습니다.', 404);
    const { data: file, error: downloadError } = await client.storage
      .from('teacher-references')
      .download(document.storage_path);
    if (downloadError || !file)
      throw new ApiError('파일을 다운로드하지 못했습니다. 업로드를 다시 확인해 주세요.', 503);
    if (file.size !== document.size || file.size > MAX_REFERENCE_BYTES)
      throw new ApiError('파일 크기가 등록 정보와 다릅니다.');
    const bytes = new Uint8Array(await file.arrayBuffer());
    const format = detectReferenceFormat(bytes, document.filename);
    if (imageFormats.includes(format) && bytes.length > MAX_PHOTO_BYTES)
      throw new ApiError('사진은 8MB 이하만 올려 주세요.');
    const extracted = await extractReference(bytes, format, async (image, mime) => {
      await reserveGenerationAttempt(client, Number(process.env.DAILY_GENERATION_LIMIT || 30));
      const { transcribeImage } = await import('@/lib/references/ocr');
      return transcribeImage(image, mime);
    });
    const { error: updateError } = await client.rpc('set_reference_extraction_status', {
      p_id: id,
      p_status: 'extracted',
    });
    if (updateError) throw new ApiError('추출 상태를 저장하지 못했습니다.', 503);
    return jsonResponse(extracted);
  } catch (error) {
    return failure(error);
  }
}
