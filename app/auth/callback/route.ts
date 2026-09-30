import { NextResponse } from 'next/server';
import { getServerSupabase } from '@/lib/supabase/server';
import { safeNextPath } from '@/lib/auth';

export async function GET(request: Request) {
  const url = new URL(request.url);
  const next = safeNextPath(url.searchParams.get('next'));
  const code = url.searchParams.get('code');
  if (!code) return NextResponse.redirect(new URL('/login?error=expired', url.origin));
  try {
    const client = await getServerSupabase();
    const { error } = await client.auth.exchangeCodeForSession(code);
    if (error) throw error;
    return NextResponse.redirect(new URL(next, url.origin));
  } catch {
    return NextResponse.redirect(new URL('/login?error=expired', url.origin));
  }
}
