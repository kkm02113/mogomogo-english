import type { SupabaseClient, User } from '@supabase/supabase-js';
import { ApiError } from './http.ts';

export async function authenticatedUser(client: Pick<SupabaseClient, 'auth'>): Promise<User> {
  const { data, error } = await client.auth.getUser();
  if (error || !data.user)
    throw new ApiError('로그인이 필요합니다. 이메일 링크로 로그인해 주세요.', 401);
  return data.user;
}

export async function requireUser(): Promise<{ client: SupabaseClient; userId: string }> {
  const { getServerSupabase } = await import('./supabase/server.ts');
  const client = await getServerSupabase();
  const user = await authenticatedUser(client);
  return { client, userId: user.id };
}

export function safeNextPath(value: string | null): string {
  if (
    !value ||
    !value.startsWith('/') ||
    value.startsWith('//') ||
    value.includes('\\') ||
    /\p{Cc}/u.test(value)
  )
    return '/';
  return value;
}
