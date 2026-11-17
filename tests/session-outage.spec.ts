import { test, expect } from '@playwright/test';

test('a real SDK lookup failure preserves private drafts until session lookup recovers', async ({
  page,
}) => {
  await page.route('**/api/session', (route) =>
    route.fulfill({
      json: { signedIn: true, aiReady: false, email: 'teacher@example.test' },
    }),
  );
  await page.route('**/api/exams', (route) => route.fulfill({ json: { exams: [] } }));
  await page.goto('/mock/new');
  await page.getByRole('button', { name: '예시 시험지 열기', exact: true }).first().click();
  await page.getByLabel('시험지 제목').fill('PRIVATE_REAL_SESSION_RETRY');
  await expect
    .poll(() =>
      page.evaluate(() => {
        const raw = sessionStorage.getItem('mogo_workspace_v1');
        return raw ? JSON.parse(raw).exam?.title : null;
      }),
    )
    .toBe('PRIVATE_REAL_SESSION_RETRY');

  const session = {
    access_token: 'synthetic-access-token',
    refresh_token: 'synthetic-refresh-token',
    expires_in: 3600,
    expires_at: Math.floor(Date.now() / 1000) + 3600,
    token_type: 'bearer',
    user: {
      id: '11111111-1111-4111-8111-111111111111',
      aud: 'authenticated',
      role: 'authenticated',
      email: 'teacher@example.test',
    },
  };
  await page.context().addCookies([
    {
      name: 'sb-localhost-auth-token',
      value: 'base64-' + Buffer.from(JSON.stringify(session)).toString('base64url'),
      domain: 'localhost',
      path: '/',
    },
  ]);
  await page.unroute('**/api/session');
  // The real Next route and Supabase SDK contact the local synthetic auth URL.
  // Its missing /auth/v1/user endpoint fails lookup; no external account is used.
  const response = page.waitForResponse((item) => item.url().endsWith('/api/session'));
  await page.reload();
  expect((await response).status()).toBe(503);
  await expect(
    page.getByText('로그인 상태를 확인하지 못했습니다. 새로고침해 주세요.', { exact: true }),
  ).toBeVisible();
  await expect(page.getByLabel('시험지 제목')).toHaveCount(0);
  await expect
    .poll(() =>
      page.evaluate(() => {
        const raw = sessionStorage.getItem('mogo_workspace_v1');
        return raw ? JSON.parse(raw).exam?.title : null;
      }),
    )
    .toBe('PRIVATE_REAL_SESSION_RETRY');

  await page.context().clearCookies();
  await page.route('**/api/session', (route) =>
    route.fulfill({
      json: { signedIn: true, aiReady: false, email: 'teacher@example.test' },
    }),
  );
  await page.reload();
  await expect(page.getByLabel('시험지 제목')).toHaveValue('PRIVATE_REAL_SESSION_RETRY');
  await expect(page.getByRole('button', { name: /PDF 미리보기/ })).toBeDisabled();
});
