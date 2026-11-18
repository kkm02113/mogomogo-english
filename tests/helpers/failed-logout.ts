import { expect, type Page } from '@playwright/test';
export async function failLogout(page: Page) {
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
  await page.route('**/auth/v1/logout**', (route) =>
    route.fulfill({ status: 500, json: { message: 'Synthetic logout failure' } }),
  );
  await page.getByRole('button', { name: '로그아웃', exact: true }).click();
  await expect(page.getByText('로그아웃하지 못했습니다. 다시 시도해 주세요.')).toBeVisible();
}
