import { test, expect } from '@playwright/test';

test.use({ launchOptions: { executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' } });

for (const width of [360, 390, 430]) {
  test(`guest sample and PDF controls fit ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await page.goto('http://127.0.0.1:3001');
    await expect(page.getByRole('heading', { name: '오늘은 어떤 문제를 만들까요?' })).toBeVisible();
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    await page.getByRole('button', { name: /예시 시험지 열기/ }).first().click();
    await expect(page.getByRole('button', { name: /PDF 미리보기/ })).toBeVisible();
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    await page.getByRole('button', { name: /내 시험지에 저장/ }).click();
    await expect(page).toHaveURL(/\/login/);
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  });
}

test('reviewed sample can download student and teacher PDFs on a phone', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('http://127.0.0.1:3001');
  await page.getByRole('button', { name: /예시 시험지 열기/ }).first().click();
  await page.getByRole('button', { name: '전체 검토 완료' }).click();
  await page.getByRole('button', { name: /PDF 미리보기/ }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  const student = page.waitForEvent('download');
  await page.getByRole('button', { name: 'PDF 다운로드' }).click();
  expect((await student).suggestedFilename()).toMatch(/\.pdf$/);
  await page.getByRole('tab', { name: '정답·해설' }).click();
  const teacher = page.waitForEvent('download');
  await page.getByRole('button', { name: 'PDF 다운로드' }).click();
  expect((await teacher).suggestedFilename()).toMatch(/\.pdf$/);
});
