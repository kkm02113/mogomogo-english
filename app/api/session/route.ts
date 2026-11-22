import { isAuthSessionMissingError } from '@supabase/supabase-js';
import { z } from 'zod';
import { ApiError, failure, jsonResponse, readBody } from '@/lib/http';
import {
  hasPreviewSession,
  mockPreviewEnabled,
  previewEmail,
  setPreviewSession,
} from '@/lib/preview/session';
import { getServerSupabase } from '@/lib/supabase/server';

export async function GET() {
  try {
    if (mockPreviewEnabled()) {
      const signedIn = await hasPreviewSession();
      return jsonResponse({
        preview: true,
        aiReady: false,
        signedIn,
        email: signedIn ? previewEmail : undefined,
      });
    }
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

export async function POST(request: Request) {
  if (!mockPreviewEnabled()) return failure(new ApiError('사용할 수 없는 요청입니다.', 404));
  try {
    const { active } = z
      .object({ active: z.boolean() })
      .strict()
      .parse(await readBody(request, 64));
    await setPreviewSession(active);
    return jsonResponse({ signedIn: active });
  } catch (error) {
    return failure(error);
  }
}
