import type { SupabaseClient } from '@supabase/supabase-js';
import { ApiError } from '../http.ts';

export const MAX_REFERENCE_BYTES = 20 * 1024 * 1024;
export const MAX_PHOTO_BYTES = 8 * 1024 * 1024;
export const allowedExtensions = [
  'pdf',
  'docx',
  'txt',
  'hwpx',
  'jpg',
  'jpeg',
  'png',
  'webp',
] as const;
export type ReferenceFormat = (typeof allowedExtensions)[number];
export const imageFormats: readonly ReferenceFormat[] = ['jpg', 'jpeg', 'png', 'webp'];
export function referenceMime(format: ReferenceFormat): 'image/jpeg' | 'image/png' | 'image/webp' {
  return format === 'jpg' || format === 'jpeg'
    ? 'image/jpeg'
    : format === 'png'
      ? 'image/png'
      : 'image/webp';
}

export function extensionOf(filename: string): ReferenceFormat {
  const extension = filename.split('.').at(-1)?.toLowerCase();
  if (!allowedExtensions.includes(extension as ReferenceFormat))
    throw new ApiError('PDF, DOCX, TXT, HWPX, JPG, PNG, WebP 파일만 등록할 수 있습니다.');
  return extension as ReferenceFormat;
}

export async function reserveReferenceUpload(
  client: SupabaseClient,
  input: { filename: string; mime: string; size: number },
): Promise<{ id: string; storagePath: string }> {
  const filename = input.filename.trim();
  if (!filename || filename.length > 180 || /[\\/\x00-\x1f]/.test(filename))
    throw new ApiError('파일 이름을 확인해 주세요.');
  const format = extensionOf(filename);
  if (!Number.isInteger(input.size) || input.size < 1 || input.size > MAX_REFERENCE_BYTES)
    throw new ApiError('파일은 20MB 이하만 등록할 수 있습니다.');
  if (imageFormats.includes(format) && input.size > MAX_PHOTO_BYTES)
    throw new ApiError('사진은 8MB 이하만 등록할 수 있습니다.');
  const { data, error } = await client.rpc('reserve_reference_upload', {
    p_filename: filename,
    p_mime: input.mime || 'application/octet-stream',
    p_size: input.size,
  });
  if (error) {
    if (error.message.includes('authentication required'))
      throw new ApiError('로그인이 필요합니다.', 401);
    if (error.message.includes('reference quota exceeded'))
      throw new ApiError('자료는 최대 30개까지 등록할 수 있습니다.', 409);
    throw new ApiError('업로드 공간을 준비하지 못했습니다.', 503);
  }
  const row = Array.isArray(data) ? data[0] : data;
  if (!row?.id || !row?.storage_path) throw new ApiError('업로드 공간을 준비하지 못했습니다.', 503);
  return { id: row.id, storagePath: row.storage_path };
}
