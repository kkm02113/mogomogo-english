import { test, expect } from '@playwright/test';
import { createSampleExam } from '../lib/sample';

test.use({
  launchOptions: { executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' },
});

test('logout removes private exam, input, preview, and pending drafts', async ({ page }) => {
  const exam = {
    ...createSampleExam(),
    title: 'PRIVATE_TEACHER_EXAM_7341',
    passage: 'PRIVATE_SOURCE_PASSAGE_7341',
  };
  await page.route('**/api/session', (route) =>
    route.fulfill({ json: { aiReady: true, signedIn: true, email: 'teacher@example.com' } }),
  );
  await page.route('**/api/exams', (route) => route.fulfill({ json: { exams: [exam] } }));
  await page.goto('http://127.0.0.1:3001');
  await page.getByRole('button', { name: '내 시험지' }).click();
  await page.getByRole('button', { name: /열어보기/ }).click();
  await page.getByRole('button', { name: '전체 검토 완료' }).click();
  await page.getByRole('button', { name: /PDF 미리보기/ }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.evaluate(() => {
    sessionStorage.setItem('mogo_draft', 'PRIVATE_DRAFT_7341');
    sessionStorage.setItem('mogo_form', 'PRIVATE_FORM_7341');
  });
  await page
    .locator('button.account-button')
    .evaluate((element) => (element as HTMLButtonElement).click());
  await expect(page.locator('a.account-button')).toHaveCount(1);
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByText('PRIVATE_TEACHER_EXAM_7341')).toHaveCount(0);
  await expect(page.getByText('PRIVATE_SOURCE_PASSAGE_7341')).toHaveCount(0);
  await expect(page.getByRole('button', { name: /PDF 미리보기/ })).toHaveCount(0);
  expect(
    await page.evaluate(() => [
      sessionStorage.getItem('mogo_draft'),
      sessionStorage.getItem('mogo_form'),
    ]),
  ).toEqual([null, null]);
});

test('a generation response arriving after logout cannot restore private material', async ({
  page,
}) => {
  const exam = {
    ...createSampleExam(),
    title: 'LATE_PRIVATE_EXAM_7341',
    passage: 'LATE_PRIVATE_SOURCE_7341',
  };
  let finishRequest!: () => Promise<void>;
  let markRequested!: () => void;
  const requested = new Promise<void>((resolve) => {
    markRequested = resolve;
  });
  await page.route('**/api/session', (route) =>
    route.fulfill({ json: { aiReady: true, signedIn: true, email: 'teacher@example.com' } }),
  );
  await page.route('**/api/exams', (route) => route.fulfill({ json: { exams: [] } }));
  await page.route('**/api/generate', async (route) => {
    await new Promise<void>((resolve) => {
      finishRequest = async () => {
        await route.fulfill({ json: { exam } });
        resolve();
      };
      markRequested();
    });
  });
  await page.goto('http://127.0.0.1:3001');
  await page
    .getByLabel('지문 텍스트 직접 입력 또는 추출 결과 수정')
    .fill('Students compare evidence carefully in a classroom. '.repeat(12));
  await page.getByRole('button', { name: /AI 문제 만들기/ }).click();
  await requested;
  await page.getByRole('button', { name: '로그아웃' }).click();
  await expect(page.locator('a.account-button')).toHaveCount(1);
  await finishRequest();
  await expect(page.getByText('LATE_PRIVATE_EXAM_7341')).toHaveCount(0);
  await expect(page.getByRole('button', { name: /PDF 미리보기/ })).toHaveCount(0);
  await expect(page.getByLabel('지문 텍스트 직접 입력 또는 추출 결과 수정')).toHaveValue('');
});
