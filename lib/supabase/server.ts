import { cookies } from 'next/headers';
import { createServerClient } from '@supabase/ssr';
import { ApiError } from '../http.ts';
import { mockPreviewEnabled } from '../preview/mode.ts';

export async function getServerSupabase() {
  if (mockPreviewEnabled()) throw new ApiError('테스트에서 계정 서버를 사용하지 않습니다.', 503);
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) throw new ApiError('계정 서버 연결 전입니다.', 503);
  const jar = await cookies();
  return createServerClient(url, key, {
    cookies: {
      getAll: () => jar.getAll(),
      setAll: (items) => {
        try {
          items.forEach(({ name, value, options }) => jar.set(name, value, options));
        } catch {
          /* Server components cannot write cookies; route handlers can. */
        }
      },
    },
  });
}
