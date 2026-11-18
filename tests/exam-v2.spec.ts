import { test, expect } from '@playwright/test';
import { examFixture } from './fixtures/exam-v2';
import { questionFixture } from './fixtures/question-v2';
import { examV2Schema } from '../lib/domain/exam-v2';

test('v2 reopens, edits and saves native structure while preserving review locks on a phone', async ({
  page,
}, testInfo) => {
  let stored = examV2Schema.parse({
    ...examFixture(),
    title: 'W2 합성 저장 시험지',
    questions: [questionFixture('topic'), questionFixture('summary')],
    qualityWarnings: [
      {
        id: 'warning-1',
        questionId: 'topic-0',
        reason: '합성 경고',
        evidence: '교사 확인 필요',
        acknowledgedAt: null,
      },
    ],
  });
  const summaryData = structuredClone(stored.questions[1].data);
  let writes = 0;
  await page.route('**/api/session', (route) =>
    route.fulfill({ json: { signedIn: true, aiReady: false, email: 'teacher@example.com' } }),
  );
  await page.route('**/api/exams', async (route) => {
    if (route.request().method() === 'POST') {
      const body = route.request().postDataJSON();
      expect(body.exam.sourceV2).toBeUndefined();
      stored = examV2Schema.parse(body.exam);
      writes++;
      return route.fulfill({ json: { saved: true } });
    }
    return route.fulfill({ json: { exams: [stored] } });
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/mock/new');
  await page.getByRole('link', { name: '내 시험지', exact: true }).click();
  await page.getByRole('button', { name: /열어보기/ }).click();
  await expect(page.getByLabel('시험지 제목')).toHaveValue(stored.title);
  await expect(page.locator('.question-number').first()).toHaveText('18번');
  await expect(page.getByText('합성 경고', { exact: true })).toBeVisible();
  const preview = page.getByRole('button', { name: /PDF 미리보기/ });
  await expect(preview).toBeDisabled();
  const first = page.getByRole('region', { name: '문항 편집', exact: true });
  await first.getByRole('button', { name: '문항 수정' }).click();
  for (const field of ['지문', '지문 근거']) {
    const editor = first.getByRole('textbox', { name: field, exact: true });
    const original = await editor.inputValue();
    await editor.fill('   ');
    await expect(first.locator('.error-text')).toBeVisible();
    const reviewed = first.getByRole('checkbox', { name: '문제·정답·해설을 확인했어요' });
    await expect(reviewed).toBeDisabled();
    await expect(reviewed).not.toBeChecked();
    await expect(preview).toBeDisabled();
    if (field === '지문 근거')
      await page.screenshot({ path: testInfo.outputPath('w2-empty-content-blocked.png') });
    await editor.fill(original);
    await expect(first.locator('.error-text')).toHaveCount(0);
  }
  await first.getByRole('textbox', { name: '문제', exact: true }).fill('교사가 고친 발문');
  await first.getByRole('button', { name: '수정 닫기' }).click();
  await page.getByRole('checkbox', { name: '문제·정답·해설을 확인했어요' }).nth(0).check();

  await expect(preview).toBeDisabled();
  await expect(page.getByRole('button', { name: '문항 검토 후 경고 확인' })).toHaveCount(2);
  await page.getByRole('button', { name: '문항 검토 후 경고 확인' }).first().click();
  await page.getByRole('button', { name: '문항 검토 후 경고 확인' }).click();
  await page.getByLabel('다음 문항', { exact: true }).click();
  await page.getByRole('checkbox', { name: '문제·정답·해설을 확인했어요' }).check();
  await expect(preview).toBeEnabled();
  await page.getByRole('button', { name: '이전 문항', exact: true }).click();
  await page.getByRole('button', { name: /내 시험지에 저장/ }).click();
  await expect.poll(() => writes).toBe(1);
  expect(stored.questions[0].stem).toBe('교사가 고친 발문');
  expect(stored.questions[1].data).toEqual(summaryData);
  await page.reload();
  await page.getByRole('link', { name: '내 시험지', exact: true }).click();
  await page.getByRole('button', { name: /열어보기/ }).click();
  await expect(page.getByRole('heading', { name: '교사가 고친 발문' })).toBeVisible();
  await expect(preview).toBeEnabled();
  await page.screenshot({ path: testInfo.outputPath('w2-native-reviewed.png'), fullPage: true });
  await expect
    .poll(() => page.evaluate(() => document.documentElement.scrollWidth))
    .toBeLessThanOrEqual(390);
  await page.getByRole('button', { name: '로그아웃', exact: true }).click();
  await expect(page.getByLabel('시험지 제목')).toHaveCount(0);
  await expect(preview).toHaveCount(0);
});
