import { mkdir } from 'node:fs/promises';
import { test, expect } from '@playwright/test';
import { mockTeacher } from './helpers/mock-generation';
import { advanceToMockConfirm } from './helpers/mock-wizard';
import { assertVisualRules } from './helpers/workspace-visual';

for (const width of [390, 1366]) {
  test(`all three wizard steps meet the visual rules at ${width}px`, async ({ page }) => {
    const height = width === 390 ? 844 : 768;
    await page.setViewportSize({ width, height });
    await page.goto('/mock/new');
    await expect(page.getByRole('button', { name: '구성표로', exact: true })).toBeVisible();
    await assertVisualRules(page, page.locator('main.workspace'), width, height);
    await page.getByRole('button', { name: '예시 지문으로 체험', exact: true }).click();
    await page.getByLabel('지문 이름', { exact: true }).fill('A'.repeat(160));
    await page.getByRole('button', { name: '구성표로', exact: true }).click();
    await assertVisualRules(page, page.locator('main.workspace'), width, height);
    await page.getByRole('button', { name: '확인으로', exact: true }).click();
    await assertVisualRules(page, page.locator('main.workspace'), width, height);
    const label = page.locator('.mock-confirm-list span').first();
    const bounds = await label.boundingBox();
    expect(bounds!.x).toBeGreaterThanOrEqual(0);
    expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(width);
    expect(await label.evaluate((element) => element.scrollWidth)).toBeLessThanOrEqual(
      Math.ceil(bounds!.width),
    );
    await page.reload();
    await expect(page.getByRole('heading', { name: '확인과 생성', exact: true })).toBeVisible();
    await assertVisualRules(page, page.locator('main.workspace'), width, height);
  });
}

test('visual sources stay readable with editable choices at 390px', async ({ page }) => {
  const captureDir = process.env.W2B_CAPTURE_DIR;
  if (captureDir) await mkdir(captureDir, { recursive: true });
  await page.setViewportSize({ width: 390, height: 844 });
  const teacher = await mockTeacher(page);
  await page.goto('/mock/new');
  await page.getByRole('button', { name: '예시 지문으로 체험', exact: true }).click();
  await advanceToMockConfirm(page);
  await page.getByRole('button', { name: '예시 문항 생성', exact: true }).click();

  const reader = page.getByRole('region', { name: '문항 본문' });
  const figure = reader.getByRole('figure');
  const navigation = page.getByLabel('문항 이동');
  for (const [number, evidenceLabel, evidenceValue] of [
    [25, 'Thursday', '41 visits'],
    [27, 'Day', 'Saturday'],
    [28, 'Day', 'Friday'],
  ] as const) {
    await navigation.selectOption({ label: `${number}번` });
    await expect(figure).toBeVisible();
    await expect(figure).toHaveAccessibleName(/\S/);
    expect(await figure.locator('dt').count()).toBeGreaterThanOrEqual(2);
    await expect(figure.locator('svg').first()).toHaveCount(number === 25 ? 1 : 0);
    await expect(figure.locator('dt mark')).toHaveText(evidenceLabel);
    await expect(figure.locator('dd mark')).toHaveText(evidenceValue);
    await expect(reader.locator('.question-passage')).toHaveCount(0);
    await expect(reader.getByText('근거를 자료에서 찾지 못했습니다.')).toHaveCount(0);
    if (captureDir) {
      await reader.scrollIntoViewIfNeeded();
      await page.screenshot({
        path: `${captureDir}/review-${number}-390.png`,
        animations: 'disabled',
      });
    }
    await expect
      .poll(() => page.evaluate(() => document.documentElement.scrollWidth))
      .toBeLessThanOrEqual(390);
  }

  await page.getByRole('button', { name: '문항 수정' }).click();
  const editor = page.getByRole('region', { name: '문항 편집' });
  await expect(editor.getByText(/안내문은 읽기 전용입니다/)).toBeVisible();
  const evidence = editor.getByLabel('자료 근거');
  const originalEvidence = await evidence.inputValue();
  await evidence.fill('Riverside Story Walk');
  await expect(figure.locator('figcaption mark')).toHaveText('Riverside Story Walk');
  await expect(figure.locator('dl mark')).toHaveCount(0);
  await evidence.fill('자료에 없는 문장');
  await expect(reader.getByText('근거를 자료에서 찾지 못했습니다.')).toBeVisible();
  await expect(figure.locator('mark')).toHaveCount(0);
  await evidence.fill(originalEvidence);
  const choice = editor.getByLabel('보기 1', { exact: true });
  await choice.fill('교사가 수정한 예시 보기');
  await expect(reader.getByText('교사가 수정한 예시 보기')).toBeVisible();
  await expect(editor.getByRole('button', { name: '정답 1번' })).toBeEnabled();
  await page.getByRole('button', { name: '예시 문항 다시 만들기', exact: true }).click();
  await expect.poll(() => teacher.results.length).toBe(2);
  expect(teacher.results[1]).toEqual({ count: 1, partial: false, model: 'mock/draft' });
  await expect(reader.getByText('교사가 수정한 예시 보기')).toHaveCount(0);
  await expect(figure).toBeVisible();
});
