import { jsonResponse } from '@/lib/http';
import { getServerSupabase } from '@/lib/supabase/server';

export async function GET() {
  try {
    const client = await getServerSupabase();
    const { data } = await client.auth.getUser();
    return jsonResponse({
      aiReady: !!process.env.OPENROUTER_API_KEY && !!process.env.OPENROUTER_MODEL,
      signedIn: !!data.user,
      email: data.user?.email,
    });
  } catch {
    return jsonResponse({ aiReady: false, signedIn: false });
  }
}
