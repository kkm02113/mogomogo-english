import type { SupabaseClient } from '@supabase/supabase-js';
import { ApiError } from '../http.ts';
import type { ReferenceHit } from './types';

export function makeSearchQuery(passage: string): string {
  const words = passage.toLowerCase().match(/[a-z]{4,}/g) || [];
  return [
    ...new Set(
      words.filter(
        (word) => !['about', 'with', 'from', 'that', 'this', 'which', 'when'].includes(word),
      ),
    ),
  ]
    .slice(0, 8)
    .join(' OR ');
}

export async function searchReferenceChunks(
  client: SupabaseClient,
  query: string,
  types: string[],
  limit = 5,
): Promise<ReferenceHit[]> {
  const terms = makeSearchQuery(query);
  if (!terms) return [];
  const { data, error } = await client.rpc('search_reference_chunks', {
    p_query: terms,
    p_types: types,
    p_limit: Math.min(Math.max(limit, 0), 5),
  });
  if (error) throw new ApiError('참고 자료를 검색하지 못했습니다.', 503);
  return (data || []).map(
    (row: { document_id: string; filename: string; page_number: number | null; text: string }) => ({
      documentId: row.document_id,
      filename: row.filename,
      page: row.page_number,
      text: row.text,
    }),
  );
}

export async function listReferences(client: SupabaseClient) {
  const { data, error } = await client
    .from('reference_documents')
    .select('id,filename,status,created_at,question_types')
    .order('created_at', { ascending: false })
    .limit(30);
  if (error) throw new ApiError('자료 목록을 불러오지 못했습니다.', 503);
  return (data || []).map((row) => ({
    id: row.id,
    filename: row.filename,
    status: row.status,
    createdAt: row.created_at,
    questionTypes: row.question_types,
  }));
}

export async function deleteReference(client: SupabaseClient, id: string): Promise<void> {
  const marked = await client.rpc('mark_reference_deleting', { p_id: id });
  if (marked.error || !marked.data) throw new ApiError('자료를 찾을 수 없습니다.', 404);
  const { error: storageError } = await client.storage
    .from('teacher-references')
    .remove([marked.data as string]);
  if (storageError)
    throw new ApiError(
      '원본 파일 삭제가 지연되었습니다. 자료는 검색에서 제외되었으며 다시 삭제할 수 있습니다.',
      503,
    );
  const final = await client.rpc('finalize_reference_deletion', { p_id: id });
  if (final.error || !final.data)
    throw new ApiError('자료 정리가 지연되었습니다. 다시 삭제를 눌러 주세요.', 503);
}
