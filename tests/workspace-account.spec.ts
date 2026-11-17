import { advanceToMockConfirm } from './helpers/mock-wizard';
import { test, expect, type Page } from '@playwright/test';
import { createSampleExam } from '../lib/sample';

const editorName = '지문 텍스트 직접 입력 또는 추출 결과 수정';
const passage = 'Students compare evidence carefully before making classroom choices. '.repeat(12);

async function commitResponses(page: Page) {
  await page.evaluate(
    () =>
      new Promise<void>((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
      ),
  );
}

async function failLogout(page: Page) {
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

test('failed logout releases generation controls while rejecting the stale result', async ({
  page,
}) => {
  await page.route('**/api/session', (route) =>
    route.fulfill({ json: { signedIn: true, aiReady: true, email: 'teacher@example.test' } }),
  );
  await page.route('**/api/exams', (route) => route.fulfill({ json: { exams: [] } }));
  let release!: () => void;
  let requested!: () => void;
  let settled!: () => void;
  const finished = new Promise<void>((resolve) => {
    settled = resolve;
  });
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  const ready = new Promise<void>((resolve) => {
    requested = resolve;
  });
  await page.route('**/api/generate', async (route) => {
    requested();
    await gate;
    await route.fulfill({
      json: { exam: { ...createSampleExam(), title: 'STALE_GENERATION_AFTER_FAILED_LOGOUT' } },
    });
    settled();
  });
  await page.goto('/mock/new');
  await page.getByLabel(editorName).fill(passage);
  await advanceToMockConfirm(page);
  await page.getByRole('button', { name: /예시 문항 생성/ }).click();
  await ready;
  await failLogout(page);
  release();
  await finished;
  await commitResponses(page);
  await expect(page.getByRole('button', { name: /예시 문항 생성/ })).toBeEnabled();
  await page.getByRole('button', { name: '이전 단계', exact: true }).click();
  await page.getByRole('button', { name: '이전 단계', exact: true }).click();
  await expect(page.getByLabel(editorName)).toHaveValue(passage);
  await expect(page.getByLabel('시험지 제목')).toHaveCount(0);
});

test('malformed saved drafts are discarded without preventing navigation', async ({ page }) => {
  await page.addInitScript(() => sessionStorage.setItem('mogo_workspace_v1', '{broken-json'));
  await page.route('**/api/session', (route) =>
    route.fulfill({ json: { signedIn: false, aiReady: false } }),
  );
  await page.goto('/mock/new');
  await expect(page.getByLabel(editorName)).toHaveValue('');
  await page.getByRole('link', { name: '이용 안내', exact: true }).click();
  await expect(page).toHaveURL(/\/guide$/);
  await expect(
    page.getByRole('heading', { name: '지문 한 편에서, 시험지 한 장까지.' }),
  ).toBeVisible();
});

test('failed logout restarts a pending list and never applies its stale private response', async ({
  page,
}) => {
  await page.route('**/api/session', (route) =>
    route.fulfill({
      json: { signedIn: true, aiReady: false, email: 'teacher@example.test' },
    }),
  );
  const stale = { ...createSampleExam(), title: 'STALE_LIST_AFTER_FAILED_LOGOUT' };
  const fresh = { ...createSampleExam(), title: '새 계정 검사 후 시험지' };
  let release!: () => void;
  let requested!: () => void;
  let first = true;
  let settled!: () => void;
  const finished = new Promise<void>((resolve) => {
    settled = resolve;
  });
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  const ready = new Promise<void>((resolve) => {
    requested = resolve;
  });
  await page.route('**/api/exams', async (route) => {
    if (!first) return route.fulfill({ json: { exams: [fresh] } });
    first = false;
    requested();
    await gate;
    await route.fulfill({ json: { exams: [stale] } });
    settled();
  });
  await page.goto('/mock/new');
  await ready;
  await failLogout(page);
  release();
  await finished;
  await commitResponses(page);
  await page.getByRole('link', { name: '내 시험지', exact: true }).click();
  await expect(page.getByRole('heading', { name: fresh.title, exact: true })).toBeVisible();
  await expect(page.getByText(stale.title)).toHaveCount(0);
});
