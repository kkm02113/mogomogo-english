import type { SupabaseClient } from '@supabase/supabase-js';
import { ApiError } from '../http.ts';
import { searchReferenceChunks } from '../references/search.ts';
import type { ReferenceHit } from '../references/types';

export async function getGenerationContext(
  client: SupabaseClient,
  userId: string,
  passage: string,
  types: string[],
): Promise<ReferenceHit[]> {
  const { data, error } = await client.auth.getUser();
  if (error || !data.user) throw new ApiError('로그인이 필요합니다.', 401);
  if (data.user.id !== userId) throw new ApiError('계정 정보가 일치하지 않습니다.', 403);
  return (await searchReferenceChunks(client, passage, types, 5))
    .slice(0, 5)
    .map((hit) => ({ ...hit, text: hit.text.slice(0, 2500) }));
}

export async function getPassageDraftContext(
  client: SupabaseClient,
  userId: string,
  topicOrSeed: string,
  types: string[],
): Promise<ReferenceHit[]> {
  const matched = await getGenerationContext(client, userId, topicOrSeed, types);
  if (matched.length) return matched;
  const { data: documents, error: documentsError } = await client
    .from('reference_documents')
    .select('id,filename')
    .eq('status', 'approved')
    .order('created_at', { ascending: false })
    .limit(5);
  if (documentsError) throw new ApiError('승인 자료를 불러오지 못했습니다.', 503);
  if (!documents?.length) return [];
  const names = new Map(documents.map((document) => [document.id, document.filename]));
  const { data: chunks, error: chunksError } = await client
    .from('reference_chunks')
    .select('document_id,page_number,text')
    .in('document_id', [...names.keys()])
    .order('id', { ascending: false })
    .limit(5);
  if (chunksError) throw new ApiError('승인 자료 문단을 불러오지 못했습니다.', 503);
  return (chunks || [])
    .filter((chunk) => names.has(chunk.document_id))
    .map((chunk) => ({
      documentId: chunk.document_id,
      filename: names.get(chunk.document_id)!,
      page: chunk.page_number,
      text: chunk.text.slice(0, 2500),
    }));
}
