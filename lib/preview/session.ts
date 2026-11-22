import { cookies } from 'next/headers';
import { ApiError } from '../http';
import { mockPreviewEnabled } from './mode';
export { mockPreviewEnabled } from './mode';

const sessionCookie = 'mogo_mock_preview';
export const previewEmail = 'teacher@preview.invalid';

export async function hasPreviewSession() {
  return mockPreviewEnabled() && (await cookies()).get(sessionCookie)?.value === 'active';
}

export async function requirePreviewSession() {
  if (!(await hasPreviewSession())) throw new ApiError('Mock 테스트를 시작해 주세요.', 401);
}

export async function setPreviewSession(active: boolean) {
  if (!mockPreviewEnabled()) throw new ApiError('사용할 수 없는 요청입니다.', 404);
  (await cookies()).set(sessionCookie, active ? 'active' : '', {
    httpOnly: true,
    secure: true,
    sameSite: 'lax',
    path: '/',
    ...(active ? {} : { maxAge: 0 }),
  });
}

export async function requireAppSession() {
  if (mockPreviewEnabled()) return requirePreviewSession();
  const { requireUser } = await import('../auth');
  await requireUser();
}
