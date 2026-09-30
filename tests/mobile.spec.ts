import { test, expect } from '@playwright/test';
import { createSampleExam } from '../lib/sample';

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

test('quality warning keeps generated PDF locked until question review and acknowledgment', async ({ page }) => {
  const exam = { ...createSampleExam(), sample: false, generation: { model: 'test/model', generatedAt: new Date().toISOString(), references: [] } };
  exam.questions = [exam.questions[0]];
  const warning = { id: crypto.randomUUID(), questionId: exam.questions[0].id, reason: '근거 재확인', evidence: '교사가 확인할 문장', acknowledgedAt: null };
  await page.route('**/api/session', route => route.fulfill({ json: { aiReady: true, signedIn: true, email: 'teacher@example.com' } }));
  await page.route('**/api/exams', route => route.fulfill({ json: { exams: [] } }));
  await page.route('**/api/references', route => route.fulfill({ json: { documents: [] } }));
  await page.route('**/api/generate', route => route.fulfill({ json: { exam: { ...exam, qualityWarnings: [warning] } } }));
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('http://127.0.0.1:3001');
  await page.getByLabel('영어 지문').fill('Students compare evidence carefully in a classroom. '.repeat(12));
  await page.getByRole('button', { name: /AI 문제 만들기/ }).click();
  await expect(page.getByText('근거 재확인')).toBeVisible();
  await expect(page.getByRole('button', { name: /PDF 미리보기/ })).toBeDisabled();
  await page.getByText('문제·정답·해설을 확인했어요').click();
  await page.getByRole('button', { name: '문항 검토 후 경고 확인' }).click();
  await expect(page.getByRole('button', { name: /PDF 미리보기/ })).toBeEnabled();
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
});

test('reference library entry and guest sign-in fit a 360px phone', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 780 });
  await page.goto('http://127.0.0.1:3001');
  await page.getByRole('button', { name: /toggle sidebar/i }).click();
  await page.getByRole('button', { name: '교사 자료함' }).click();
  await expect(page.getByRole('link', { name: '로그인하기' })).toBeVisible();
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
});
