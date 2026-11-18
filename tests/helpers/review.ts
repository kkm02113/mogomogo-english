import { type Page } from '@playwright/test';
export async function reviewSample(page: Page) {
  await page.locator('.review-bulk > summary').click();
  await page.getByRole('button', { name: '전체 검토 완료', exact: true }).click();
  await page
    .getByRole('alertdialog')
    .getByRole('button', { name: '검토 완료로 표시', exact: true })
    .click();
}
