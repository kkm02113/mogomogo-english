import type { SupabaseClient } from '@supabase/supabase-js';
import { ApiError } from '../http.ts';
import { searchReferenceChunks } from '../references/search.ts';
import type { ReferenceHit } from '../references/types';

export async function getGenerationContext(client: SupabaseClient, userId: string, passage: string, types: string[]): Promise<ReferenceHit[]> {
  const { data, error } = await client.auth.getUser();
  if (error || !data.user) throw new ApiError('로그인이 필요합니다.', 401);
  if (data.user.id !== userId) throw new ApiError('계정 정보가 일치하지 않습니다.', 403);
  return (await searchReferenceChunks(client, passage, types, 5)).slice(0, 5).map(hit => ({ ...hit, text: hit.text.slice(0, 2500) }));
}
