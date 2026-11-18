import { failLogout } from './helpers/failed-logout';
import { test, expect } from '@playwright/test';
import { createSampleExam } from '../lib/sample';
import { mockTeacher } from './helpers/mock-generation';
import { reviewSample } from './helpers/review';
import { assertVisualRules } from './helpers/workspace-visual';

test('a direct locked print URL shows a review return and never requests a PDF', async ({
  page,
}) => {
  await mockTeacher(page);
  const exam = createSampleExam();
  await page.route('**/api/exams', (route) => route.fulfill({ json: { exams: [exam] } }));
  let requests = 0;
  page.on('request', (request) => {
    if (request.url().endsWith('/api/render')) requests++;
  });
  await page.goto(`/exams/${exam.id}/print`);
  await expect(
    page.getByRole('heading', { name: '출력 전 검토가 필요합니다.', exact: true }),
  ).toBeVisible();
  expect(requests).toBe(0);
  await page.getByRole('button', { name: '문항 검토로 돌아가기', exact: true }).click();
  await expect(page.getByLabel('시험지 제목')).toHaveValue(exam.title);
});

for (const width of [390, 1366]) {
  test(`dedicated output at ${width}px restores local options across reload without mutating the saved exam`, async ({
    page,
  }) => {
    test.setTimeout(90000);
    await page.setViewportSize({ width, height: width === 390 ? 844 : 768 });
    await mockTeacher(page);
    const exam = createSampleExam();
    await page.route('**/api/exams', (route) => route.fulfill({ json: { exams: [exam] } }));
    await page.goto(`/exams/${exam.id}`);
    await reviewSample(page);
    await page.getByRole('button', { name: /PDF 미리보기/ }).click();
    await expect(page.getByRole('region', { name: '출력 미리보기', exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'PDF 다운로드' })).toBeEnabled({
      timeout: 30000,
    });
    await assertVisualRules(page, page.locator('main.workspace'), width, width === 390 ? 844 : 768);
    await page.getByText('인쇄 설정', { exact: true }).click();
    await page.getByLabel('학원명', { exact: true }).fill('직접 쓴 합성 학원');
    await page.getByRole('tab', { name: '정답·해설', exact: true }).click();
    await page.reload();
    await expect(page.getByRole('tab', { name: '정답·해설', exact: true })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    await page.getByText('인쇄 설정', { exact: true }).click();
    await expect(page.getByLabel('학원명', { exact: true })).toHaveValue('직접 쓴 합성 학원');
    await page.getByLabel('학원명', { exact: true }).fill('교육청');
    await expect(page.getByText(/학원명은 공식 기관/)).toBeVisible();
    await expect(page.getByRole('button', { name: 'PDF 다운로드' })).toBeDisabled();
    await page.getByRole('button', { name: '미리보기 닫기', exact: true }).click();
    await expect(page.getByLabel('시험지 제목')).toHaveValue(exam.title);
    expect(
      await page.evaluate(
        () =>
          JSON.parse(sessionStorage.getItem('mogo_workspace_v1')!).exam.settings?.academyName ?? '',
      ),
    ).toBe('');
  });
}

test('failed logout restarts output at the new epoch and rejects the earlier PDF response', async ({
  page,
}) => {
  await mockTeacher(page);
  let calls = 0;
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route('**/api/render', async (route) => {
    calls++;
    if (calls === 1) await gate;
    await route.fulfill({ status: 503, json: { error: 'synthetic failure' } }).catch(() => {});
  });
  await page.goto('/mock/new');
  await page.getByRole('button', { name: '예시 시험지 열기', exact: true }).click();
  await reviewSample(page);
  await page.getByRole('button', { name: /PDF 미리보기/ }).click();
  await expect.poll(() => calls).toBe(1);
  await failLogout(page);
  await expect.poll(() => calls).toBe(2);
  release();
  await expect(page.getByRole('button', { name: '다시 시도', exact: true })).toBeVisible();
  await expect(page.locator('canvas')).toHaveCount(0);
});
