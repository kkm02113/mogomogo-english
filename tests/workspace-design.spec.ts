import { test, expect } from '@playwright/test';
import { createSampleExam } from '../lib/sample';

test('home opens both modes directly and keeps the last mode first after reload', async ({
  page,
}) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: '어떤 시험지를 만들까요?' })).toBeVisible();
  const starts = page.locator('.mode-start');
  await expect(starts).toHaveCount(2);
  await expect(starts.first()).toHaveAccessibleName('모의고사 만들기');
  await page.getByRole('link', { name: '내신 대비 만들기', exact: true }).click();
  await expect(page).toHaveURL(/\/school$/);
  await expect(page.getByRole('heading', { name: '내신 대비', exact: true })).toBeVisible();
  await page.getByRole('link', { name: '홈', exact: true }).click();
  await expect(page).toHaveURL(/\/$/);
  await page.reload();
  await expect(starts.first()).toHaveAccessibleName('내신 대비 만들기');
  await page.getByRole('link', { name: '모의고사 만들기', exact: true }).click();
  await expect(page).toHaveURL(/\/mock\/new$/);
  await expect(page.getByLabel('지문 텍스트 직접 입력 또는 추출 결과 수정')).toBeVisible();
});

for (const width of [390, 1023, 1024, 1366]) {
  test(`navigation has one responsive menu at ${width}px and highlights the current route`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 844 });
    await page.goto('/');
    const desktop = page.getByRole('navigation', { name: '주 메뉴', exact: true });
    const mobile = page.getByRole('navigation', { name: '하단 메뉴', exact: true });
    if (width >= 1024) {
      await expect(desktop).toBeVisible();
      await expect(mobile).toBeHidden();
      await expect(desktop.getByRole('link')).toHaveCount(6);
      await desktop.getByRole('link', { name: '내 시험지', exact: true }).click();
    } else {
      await expect(desktop).toBeHidden();
      await expect(mobile).toBeVisible();
      await expect(mobile.getByRole('link')).toHaveCount(5);
      await mobile.getByRole('link', { name: '내 시험지', exact: true }).click();
    }
    await expect(page).toHaveURL(/\/exams$/);
    await expect(page.locator('nav:visible [aria-current="page"]')).toHaveText('내 시험지');
    await expect
      .poll(() => page.evaluate(() => document.documentElement.scrollWidth))
      .toBeLessThanOrEqual(width);
  });
}

test('mobile more links to the shared library, settings and guide', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await page
    .getByRole('navigation', { name: '하단 메뉴' })
    .getByRole('link', { name: '더보기' })
    .click();
  await expect(page).toHaveURL(/\/more$/);
  await page.getByRole('link', { name: '자료함', exact: true }).click();
  await expect(page).toHaveURL(/\/references$/);
  await expect(page.getByRole('link', { name: '로그인하기', exact: true })).toBeVisible();
  await page
    .getByRole('navigation', { name: '하단 메뉴' })
    .getByRole('link', { name: '더보기' })
    .click();
  await page.getByRole('link', { name: '설정', exact: true }).click();
  await expect(page).toHaveURL(/\/settings$/);
  await page.reload();
  await expect(page.getByRole('heading', { name: '설정', exact: true })).toBeVisible();
});

test('home resumes the current private draft and logout removes all home private data', async ({
  page,
}) => {
  const exams = Array.from({ length: 6 }, (_, index) => ({
    ...createSampleExam(),
    title: `PRIVATE_HOME_${index}`,
    createdAt: `2026-11-${10 + index}T00:00:00.000Z`,
  }));
  await page.route('**/api/session', (route) =>
    route.fulfill({ json: { signedIn: true, aiReady: false, email: 'teacher@example.test' } }),
  );
  await page.route('**/api/exams', (route) => route.fulfill({ json: { exams } }));
  await page.goto('/');
  await expect(page.locator('.recent-exam')).toHaveCount(5);
  await expect(page.locator('.recent-exam').first()).toContainText('PRIVATE_HOME_5');
  await expect(page.locator('.recent-exam').last()).toContainText('PRIVATE_HOME_1');
  await page.locator('.recent-exam').first().getByRole('button', { name: /검토/ }).click();
  await page.getByLabel('시험지 제목').fill('PRIVATE_RESUME_EDIT');
  await page.getByRole('link', { name: '홈', exact: true }).click();
  await expect(page.getByText('PRIVATE_RESUME_EDIT', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: '이어서 검토', exact: true }).click();
  await expect(page.getByLabel('시험지 제목')).toHaveValue('PRIVATE_RESUME_EDIT');
  await page.getByRole('button', { name: '로그아웃', exact: true }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByText(/PRIVATE_HOME_|PRIVATE_RESUME_EDIT/)).toHaveCount(0);
});

test('unavailable mode storage falls back without blocking home or navigation', async ({
  page,
}) => {
  await page.addInitScript(() => {
    Storage.prototype.getItem = () => {
      throw new DOMException('Storage unavailable', 'SecurityError');
    };
    Storage.prototype.setItem = () => {
      throw new DOMException('Storage unavailable', 'SecurityError');
    };
  });
  await page.goto('/');
  await expect(page.locator('.mode-start').first()).toHaveAccessibleName('모의고사 만들기');
  await page.getByRole('link', { name: '모의고사 만들기', exact: true }).click();
  await expect(page).toHaveURL(/\/mock\/new$/);
});

test('home resumes passage writing and rejects an invalid mode preference', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('mogo_last_mode', 'invalid-mode'));
  await page.goto('/');
  await expect(page.locator('.mode-start').first()).toHaveAccessibleName('모의고사 만들기');
  await page.getByRole('link', { name: '모의고사 만들기', exact: true }).click();
  const passage = 'A teacher compares classroom evidence before preparing a lesson. '.repeat(8);
  await page.getByLabel('지문 텍스트 직접 입력 또는 추출 결과 수정').fill(passage);
  await page.getByRole('link', { name: '홈', exact: true }).click();
  await expect(page.getByRole('button', { name: '이어서 작성', exact: true })).toBeVisible();
  await page.getByRole('button', { name: '이어서 작성', exact: true }).click();
  await expect(page.getByLabel('지문 텍스트 직접 입력 또는 추출 결과 수정')).toHaveValue(passage);
});
