import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { mockTeacher } from './helpers/mock-generation';
import { reviewSample } from './helpers/review';

const captureDirectory = process.env.MOBILE_CONTENT_CAPTURE_DIR;
test.use({ viewport: { width: 390, height: 844 } });

async function capture(page: Page, name: string) {
  if (!captureDirectory) return;
  await mkdir(captureDirectory, { recursive: true });
  await page.screenshot({ path: join(captureDirectory, name + '.png'), animations: 'disabled' });
}

async function aboveButton(button: Locator, reason: Locator) {
  const [buttonBox, reasonBox] = await Promise.all([button.boundingBox(), reason.boundingBox()]);
  expect(buttonBox).not.toBeNull();
  expect(reasonBox).not.toBeNull();
  const gap = buttonBox!.y - reasonBox!.y - reasonBox!.height;
  expect(gap).toBeGreaterThanOrEqual(0);
  expect(gap).toBeLessThanOrEqual(16);
}

async function openSample(page: Page) {
  await mockTeacher(page);
  await page.goto('/mock/new');
  await page.getByRole('button', { name: '예시 시험지 열기', exact: true }).click();
}

test('mobile wizard keeps the reason immediately above the blocked action', async ({ page }) => {
  await page.goto('/mock/new');
  const next = page.getByRole('button', { name: '구성표로', exact: true });
  const reason = page.getByText(/50단어 이상 입력해 주세요/);
  await expect(next).toBeDisabled();
  await expect(next).toHaveAccessibleDescription(/50단어 이상/);
  await capture(page, '01-wizard-blocked');
  await aboveButton(next, reason);
  await page.getByRole('button', { name: '예시 지문으로 체험', exact: true }).click();
  await expect(next).toBeEnabled();
  await expect(reason).toHaveCount(0);
});

test('mobile review shows the question before filters and keeps blocked review guidance with the action', async ({
  page,
}) => {
  await openSample(page);
  const reader = page.getByRole('region', { name: '문항 본문', exact: true });
  const navigation = page.getByLabel('문항 이동', { exact: true });
  const filters = page.getByLabel('검토 상태', { exact: true });
  await expect(reader).toBeVisible();
  await capture(page, '02-review-content-first');
  expect((await reader.boundingBox())!.y).toBeLessThan((await filters.boundingBox())!.y);
  await expect(reader).toBeInViewport({ ratio: 0.15 });
  await expect(navigation).toBeInViewport();
  await page.getByRole('button', { name: '문항 수정', exact: true }).click();
  await page.getByLabel('문제', { exact: true }).fill('');
  const finish = page.getByRole('button', { name: '검토 완료', exact: true });
  await expect(finish).toBeDisabled();
  await expect(finish).toHaveAccessibleDescription(/문항 형식/);
  await aboveButton(finish, page.locator('#review-action-reason'));
});

test('mobile review brings the reader into view after finding a question or resetting filters', async ({
  page,
}) => {
  await openSample(page);
  const status = page.getByLabel('검토 상태', { exact: true });
  const heading = page.locator('#review-reading-heading');
  await status.focus();
  await status.selectOption('warnings');
  await expect(status).toBeFocused();
  await expect(heading).toHaveCount(0);
  await page.getByRole('button', { name: '조건 초기화', exact: true }).click();
  await expect(heading).toBeFocused();
  await expect(heading).toBeInViewport();

  await page.getByLabel('문항 유형', { exact: true }).selectOption('topic');
  await page.getByRole('button', { name: '검토 완료', exact: true }).click();
  await page.getByRole('button', { name: '검토할 문항 찾기', exact: true }).click();
  await expect(page.getByRole('region', { name: '문항 본문' })).toContainText('2번');
  await expect(heading).toBeFocused();
  await expect(heading).toBeInViewport();
  await capture(page, '05-review-found-question');
});

test('mobile output shows the real PDF before settings and explains blocked download', async ({
  page,
}) => {
  await openSample(page);
  await reviewSample(page);
  await page.getByRole('button', { name: 'PDF 미리보기', exact: true }).click();
  const download = page.getByRole('button', { name: 'PDF 다운로드', exact: true });
  await expect(download).toBeEnabled({ timeout: 30000 });
  const firstPage = page.locator('.pdf-page canvas').first();
  const settings = page.getByText('인쇄 설정', { exact: true });
  await capture(page, '03-print-content-first');
  expect((await firstPage.boundingBox())!.y).toBeLessThan((await settings.boundingBox())!.y);
  await expect(firstPage).toBeInViewport({ ratio: 0.15 });
  await settings.click();
  const schoolName = page.getByLabel('학원명', { exact: true });
  await schoolName.fill('교육청');
  await expect(download).toBeDisabled();
  await expect(download).toHaveAccessibleDescription(/학원명은 공식 기관/);
  await aboveButton(download, page.locator('#print-download-status'));
  await expect(schoolName).toBeInViewport({ ratio: 1 });
  await capture(page, '04-print-blocked');
  await schoolName.fill('합성 영어 학원');
  await expect(download).toBeEnabled({ timeout: 30000 });
});
