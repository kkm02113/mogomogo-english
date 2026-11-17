import { isAuthSessionMissingError } from '@supabase/supabase-js';
import { ApiError, failure, jsonResponse } from '@/lib/http';
import { getServerSupabase } from '@/lib/supabase/server';

export async function GET() {
  try {
    const client = await getServerSupabase();
    const { data, error } = await client.auth.getUser();
    if (error && !isAuthSessionMissingError(error))
      throw new ApiError('로그인 상태를 확인하지 못했습니다. 새로고침해 주세요.', 503);
    return jsonResponse({
      aiReady: !!process.env.OPENROUTER_API_KEY && !!process.env.OPENROUTER_MODEL,
      signedIn: !!data.user,
      email: data.user?.email,
    });
  } catch (error) {
    return failure(error);
  }
}
