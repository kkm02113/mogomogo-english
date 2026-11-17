import { expect, type Page } from '@playwright/test';

export async function advanceToMockConfirm(page: Page) {
  await page.getByRole('button', { name: '구성표로', exact: true }).click();
  await page.getByRole('button', { name: '확인으로', exact: true }).click();
  await expect(page.getByRole('heading', { name: '확인과 생성', exact: true })).toBeVisible();
}
