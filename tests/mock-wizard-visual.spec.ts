import { test, expect } from '@playwright/test';
import { assertVisualRules } from './helpers/workspace-visual';

for (const width of [390, 1366]) {
  test(`all three wizard steps meet the visual rules at ${width}px`, async ({ page }) => {
    const height = width === 390 ? 844 : 768;
    await page.setViewportSize({ width, height });
    await page.goto('/mock/new');
    await expect(page.getByRole('button', { name: '구성표로', exact: true })).toBeVisible();
    await assertVisualRules(page, page.locator('main.workspace'), width, height);
    await page.getByRole('button', { name: '예시 지문으로 체험', exact: true }).click();
    await page.getByRole('button', { name: '구성표로', exact: true }).click();
    await assertVisualRules(page, page.locator('main.workspace'), width, height);
    await page.getByRole('button', { name: '확인으로', exact: true }).click();
    await assertVisualRules(page, page.locator('main.workspace'), width, height);
    await page.reload();
    await expect(page.getByRole('heading', { name: '확인과 생성', exact: true })).toBeVisible();
    await assertVisualRules(page, page.locator('main.workspace'), width, height);
  });
}
