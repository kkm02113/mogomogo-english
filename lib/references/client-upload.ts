import { getBrowserSupabase } from '../supabase/browser';
import type { ReferenceParagraph } from './types';

async function request<T>(url: string, options?: RequestInit): Promise<T> {
  const response = await fetch(url, options);
  let data: T & { error?: string };
  try {
    data = (await response.json()) as T & { error?: string };
  } catch {
    throw new Error('서버 응답을 읽지 못했습니다. 다시 시도해 주세요.');
  }
  if (!response.ok) throw new Error(data.error || '요청을 처리하지 못했습니다.');
  return data;
}

export async function uploadReferenceFile(
  file: File,
  onProgress: (message: string) => void,
): Promise<{ id: string; paragraphs: ReferenceParagraph[]; warnings: string[] }> {
  onProgress('업로드 권한을 준비하고 있어요…');
  const reserved = await request<{ id: string; path: string; token: string }>(
    '/api/references/upload-url',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ filename: file.name, mime: file.type, size: file.size }),
    },
  );
  try {
    onProgress('파일을 업로드하고 있어요…');
    const { error } = await getBrowserSupabase()
      .storage.from('teacher-references')
      .uploadToSignedUrl(reserved.path, reserved.token, file, {
        contentType: file.type || 'application/octet-stream',
      });
    if (error) throw new Error('파일 업로드가 실패했습니다. 다시 시도해 주세요.');
    onProgress('텍스트를 추출하고 있어요…');
    const extracted = await request<{ paragraphs: ReferenceParagraph[]; warnings: string[] }>(
      `/api/references/${reserved.id}/extract`,
      { method: 'POST' },
    );
    return { id: reserved.id, ...extracted };
  } catch (error) {
    // Keep a failed extraction visible in the teacher library for retry/removal.
    throw new Error(
      `${(error as Error).message} 교사 자료함에서 실패한 파일을 다시 추출하거나 삭제할 수 있습니다.`,
    );
  }
}

export async function discardReferenceFile(id: string): Promise<void> {
  await request(`/api/references?id=${encodeURIComponent(id)}`, { method: 'DELETE' });
}
