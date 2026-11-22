'use client';
import { FormEvent, useState } from 'react';
import Link from 'next/link';
import { getBrowserSupabase } from '@/lib/supabase/browser';

export function LoginForm({ preview }: { preview: boolean }) {
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    try {
      if (preview) {
        const response = await fetch('/api/session', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ active: true }),
        });
        if (!response.ok) throw new Error();
        window.location.assign('/');
        return;
      }
      const client = getBrowserSupabase();
      const { error } = await client.auth.signInWithOtp({
        email,
        options: { emailRedirectTo: `${window.location.origin}/auth/callback?next=%2F` },
      });
      if (error) throw error;
      setMessage('로그인 링크를 이메일로 보냈습니다. 받은 편지함을 확인해 주세요.');
    } catch {
      setMessage(
        preview
          ? '테스트를 시작하지 못했습니다. 잠시 후 다시 시도해 주세요.'
          : '로그인 링크를 보내지 못했습니다. 잠시 후 다시 시도해 주세요.',
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="login-page">
      <section className="login-card">
        <Link href="/">← 모고모고</Link>
        <h1>{preview ? 'Mock 테스트' : '선생님 로그인'}</h1>
        <p>
          {preview
            ? '합성 문항으로 기능을 체험하고, 시험지와 양식은 현재 브라우저 탭에 보관합니다.'
            : '이메일 링크로 로그인하면 시험지와 자료를 기기 간에 이어서 사용할 수 있습니다.'}
        </p>
        <form onSubmit={submit}>
          {!preview && (
            <>
              <label htmlFor="email">이메일</label>
              <input
                id="email"
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="teacher@example.com"
              />
            </>
          )}
          <button data-primary disabled={busy}>
            {preview
              ? busy
                ? '시작 중…'
                : 'Mock 테스트 시작'
              : busy
                ? '전송 중…'
                : '로그인 링크 보내기'}
          </button>
        </form>
        {message && <p role="status">{message}</p>}
        {!preview && <p>링크가 만료되었다면 다시 요청해 주세요.</p>}
      </section>
    </main>
  );
}
