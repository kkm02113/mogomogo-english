import { reviewSample } from './helpers/review';
import { test, expect, type Page } from '@playwright/test';
import { createSampleExam } from '../lib/sample';

const editorName = '지문 텍스트 직접 입력 또는 추출 결과 수정';
const passage = 'Teachers compare evidence before preparing classroom questions. '.repeat(12);

async function session(page: Page, email: string | null = null) {
  await page.route('**/api/session', (route) =>
    route.fulfill({ json: { signedIn: !!email, aiReady: false, email } }),
  );
  await page.route('**/api/exams', (route) => route.fulfill({ json: { exams: [] } }));
}

test('navigation has URLs and restores the writing draft after reload and back', async ({
  page,
}) => {
  await session(page);
  await page.goto('/mock/new');
  await page.getByLabel('시험지 이름').fill('합성 작성 초안');
  await page.getByLabel(editorName).fill(passage);
  await page.getByRole('link', { name: '내 시험지', exact: true }).click();
  await expect(page).toHaveURL(/\/exams$/);
  await page.reload();
  await expect(page.getByRole('heading', { name: /내 시험지/ })).toBeVisible();
  await page.getByRole('link', { name: '모의고사', exact: true }).click();
  await expect(page).toHaveURL(/\/mock\/new$/);
  await expect(page.getByLabel('시험지 이름')).toHaveValue('합성 작성 초안');
  await expect(page.getByLabel(editorName)).toHaveValue(passage);
  await page.reload();
  await expect(page.getByLabel(editorName)).toHaveValue(passage);
  await page.goBack();
  await expect(page).toHaveURL(/\/exams$/);
  await expect(page.getByRole('heading', { name: /내 시험지/ })).toBeVisible();
});

test('review and print URLs preserve edits and the human review gate on reload', async ({
  page,
}) => {
  await session(page);
  await page.goto('/mock/new');
  await page.getByRole('button', { name: '예시 시험지 열기', exact: true }).first().click();
  await expect(page).toHaveURL(/\/exams\/[^/]+$/);
  await page.getByLabel('시험지 제목').fill('합성 편집 초안');
  await page.getByRole('checkbox', { name: '문제·정답·해설을 확인했어요' }).first().check();
  await page.reload();
  await expect(page.getByLabel('시험지 제목')).toHaveValue('합성 편집 초안');
  await expect(
    page.getByRole('checkbox', { name: '문제·정답·해설을 확인했어요' }).first(),
  ).toBeChecked();
  await expect(page.getByRole('button', { name: /PDF 미리보기/ })).toBeDisabled();
  await reviewSample(page);
  await page.getByRole('button', { name: /PDF 미리보기/ }).click();
  await expect(page).toHaveURL(/\/exams\/[^/]+\/print$/);
  await expect(page.getByRole('region', { name: '출력 미리보기', exact: true })).toBeVisible();
  await page.getByRole('button', { name: '미리보기 닫기' }).click();
  await expect(page).toHaveURL(/\/exams\/[^/]+$/);
  await expect(page.getByRole('region', { name: '출력 미리보기', exact: true })).toHaveCount(0);
});

test('a direct unreviewed print URL keeps PDF rendering locked', async ({ page }) => {
  await session(page);
  let renders = 0;
  page.on('request', (request) => {
    if (request.url().endsWith('/api/render')) renders++;
  });
  await page.goto('/mock/new');
  await page.getByRole('button', { name: '예시 시험지 열기', exact: true }).first().click();
  await expect(page).toHaveURL(/\/exams\/[^/]+$/);
  const reviewUrl = page.url();
  await page.goto(reviewUrl + '/print');
  await expect(
    page.getByRole('heading', { name: '출력 전 검토가 필요합니다.', exact: true }),
  ).toBeVisible();
  await expect(page.getByRole('region', { name: '출력 미리보기', exact: true })).toHaveCount(0);
  expect(renders).toBe(0);
});

test('account B cannot restore account A writing or review drafts', async ({ page }) => {
  let email = 'teacher-a@example.test';
  await page.route('**/api/session', (route) =>
    route.fulfill({ json: { signedIn: true, aiReady: false, email } }),
  );
  await page.route('**/api/exams', (route) => route.fulfill({ json: { exams: [] } }));
  await page.goto('/mock/new');
  await expect(page.getByRole('button', { name: '로그아웃', exact: true })).toBeVisible();
  await page.getByLabel(editorName).fill('PRIVATE_ACCOUNT_A ' + passage);
  await page.getByRole('button', { name: '예시 시험지 열기', exact: true }).first().click();
  await page.getByLabel('시험지 제목').fill('PRIVATE_ACCOUNT_A_EXAM');
  email = 'teacher-b@example.test';
  await page.reload();
  await expect(page.getByLabel('시험지 제목')).toHaveCount(0);
  await page.getByRole('link', { name: '모의고사', exact: true }).click();
  await expect(page.getByLabel(editorName)).toHaveValue('');
  expect(
    await page.evaluate(() => sessionStorage.getItem('mogo_workspace_v1') || ''),
  ).not.toContain('PRIVATE_ACCOUNT_A');
});

test('a late saved-exam response cannot return after logout or reload', async ({ page }) => {
  const exam = { ...createSampleExam(), title: 'PRIVATE_LATE_LIST_EXAM' };
  let signedIn = true;
  let finish!: () => void;
  let requested!: () => void;
  const pending = new Promise<void>((resolve) => {
    requested = resolve;
  });
  const release = new Promise<void>((resolve) => {
    finish = resolve;
  });
  await page.route('**/api/session', (route) =>
    route.fulfill({
      json: { signedIn, aiReady: false, email: signedIn ? 'teacher@example.test' : null },
    }),
  );
  await page.route('**/api/exams', async (route) => {
    requested();
    await release;
    await route.fulfill({ json: { exams: [exam] } });
  });
  await page.goto('/mock/new');
  await pending;
  await page.getByLabel(editorName).fill('PRIVATE_WRITING ' + passage);
  signedIn = false;
  await page.getByRole('button', { name: '로그아웃', exact: true }).click();
  finish();
  await expect(page.locator('a.account-button')).toBeVisible();
  await page.getByRole('link', { name: '내 시험지', exact: true }).click();
  await expect(page.getByText('PRIVATE_LATE_LIST_EXAM')).toHaveCount(0);
  await page.reload();
  await page.getByRole('link', { name: '모의고사', exact: true }).click();
  await expect(page.getByLabel(editorName)).toHaveValue('');
});

test('unknown exam URLs have a safe empty state', async ({ page }) => {
  await session(page);
  await page.goto('/exams/unknown-synthetic-exam');
  await expect(page.getByText('시험지를 찾을 수 없습니다.', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: /PDF 미리보기/ })).toHaveCount(0);
});

test('unavailable browser storage still permits sample editing and URL navigation', async ({
  page,
}) => {
  await page.addInitScript(() => {
    Storage.prototype.setItem = () => {
      throw new DOMException('Storage unavailable', 'SecurityError');
    };
    Storage.prototype.getItem = () => {
      throw new DOMException('Storage unavailable', 'SecurityError');
    };
  });
  await session(page);
  await page.goto('/mock/new');
  await page.getByRole('button', { name: '예시 시험지 열기', exact: true }).first().click();
  await expect(page).toHaveURL(/\/exams\/[^/]+$/);
  await page.getByLabel('시험지 제목').fill('저장소 없이 편집');
  await expect(page.getByLabel('시험지 제목')).toHaveValue('저장소 없이 편집');
});

test('deleting the current saved exam also prevents its draft URL from reopening', async ({
  page,
}) => {
  const exam = { ...createSampleExam(), title: '합성 삭제 대상' };
  await session(page, 'teacher@example.test');
  let deleted = false;
  await page.route('**/api/exams', (route) =>
    route.fulfill({ json: { exams: deleted ? [] : [exam] } }),
  );
  await page.route('**/api/exams?id=**', (route) => {
    deleted = true;
    return route.fulfill({ json: { deleted: true } });
  });
  await page.goto('/exams');
  await page.getByRole('button', { name: /열어보기/ }).click();
  await expect(page.getByLabel('시험지 제목')).toHaveValue(exam.title);
  const reviewUrl = page.url();
  await page.getByRole('link', { name: '내 시험지', exact: true }).click();
  await page.getByRole('button', { name: exam.title + ' 삭제' }).click();
  await page.getByRole('button', { name: '삭제', exact: true }).click();
  await expect(page.getByRole('heading', { name: exam.title, exact: true })).toHaveCount(0);
  await expect
    .poll(() =>
      page.evaluate(() => {
        const raw = sessionStorage.getItem('mogo_workspace_v1');
        return raw ? (JSON.parse(raw).exam?.id ?? null) : null;
      }),
    )
    .toBeNull();
  await page.goto(reviewUrl);
  await expect(page.getByText('시험지를 찾을 수 없습니다.', { exact: true })).toBeVisible();
});

test('an explicit guest login handoff restores the editable exam after sign-in', async ({
  page,
}) => {
  let signedIn = false;
  await page.route('**/api/session', (route) =>
    route.fulfill({
      json: { signedIn, aiReady: false, email: signedIn ? 'teacher@example.test' : null },
    }),
  );
  await page.route('**/api/exams', (route) => route.fulfill({ json: { exams: [] } }));
  await page.goto('/mock/new');
  await page.getByLabel(editorName).fill(passage);
  await page.getByRole('button', { name: '예시 시험지 열기', exact: true }).first().click();
  await page.getByLabel('시험지 제목').fill('로그인 후 이어서 검토');
  await page.getByRole('button', { name: /내 시험지에 저장/ }).click();
  await expect(page).toHaveURL(/\/login$/);
  signedIn = true;
  await page.goto('/');
  await expect(page.getByLabel('시험지 제목')).toHaveValue('로그인 후 이어서 검토');
  await expect(page).toHaveURL(/\/exams\/[^/]+$/);
  await expect(page.getByRole('button', { name: /PDF 미리보기/ })).toBeDisabled();
});
