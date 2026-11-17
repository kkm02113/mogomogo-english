import { expect, type Locator, type Page } from '@playwright/test';

export async function assertVisualRules(page: Page, scope: Locator, width: number, height: number) {
  const primary = scope.locator('[data-primary]');
  await expect(primary).toHaveCount(1);
  await expect(primary).toBeVisible();
  const box = await primary.boundingBox();
  expect(box).not.toBeNull();
  expect(box!.height).toBeGreaterThanOrEqual(48);
  expect(box!.x).toBeGreaterThanOrEqual(0);
  expect(box!.x + box!.width).toBeLessThanOrEqual(width);
  const role = await scope.getAttribute('role');
  if (role === 'dialog' || role === 'alertdialog') {
    const container = await scope.boundingBox();
    expect(container).not.toBeNull();
    expect(box!.x).toBeGreaterThanOrEqual(container!.x);
    expect(box!.x + box!.width).toBeLessThanOrEqual(container!.x + container!.width);
  }
  if (width < 1024) {
    expect(box!.y).toBeGreaterThanOrEqual(height * 0.75);
    expect(box!.width).toBeGreaterThanOrEqual(width * 0.9);
    expect(box!.y + box!.height).toBeLessThanOrEqual(height);
  }
  const tooSmall = await scope
    .locator('button,a,select,textarea,input,summary,[role="tab"]')
    .evaluateAll((elements) =>
      elements.flatMap((element) => {
        const rect = element.getBoundingClientRect();
        const style = getComputedStyle(element);
        if (
          !rect.width ||
          !rect.height ||
          style.visibility === 'hidden' ||
          style.opacity === '0' ||
          element.getAttribute('aria-hidden') === 'true' ||
          style.clip !== 'auto'
        )
          return [];
        if (rect.width >= 43.5 && rect.height >= 43.5) return [];
        return [
          {
            element: element.tagName,
            name: element.getAttribute('aria-label') || element.textContent?.trim().slice(0, 60),
            width: rect.width,
            height: rect.height,
          },
        ];
      }),
    );
  expect(tooSmall).toEqual([]);
  await expect
    .poll(() => page.evaluate(() => document.documentElement.scrollWidth))
    .toBeLessThanOrEqual(width);
  const unnamed = await page
    .locator('[data-status]')
    .evaluateAll(
      (elements) =>
        elements.filter(
          (element) => !(element.getAttribute('aria-label') || element.textContent?.trim()),
        ).length,
    );
  expect(unnamed).toBe(0);
  const fonts = await scope.locator('p,small,button,a').evaluateAll((elements) =>
    elements.flatMap((element) => {
      const rect = element.getBoundingClientRect();
      return rect.width && rect.height && parseFloat(getComputedStyle(element).fontSize) < 14
        ? [element.tagName + ': ' + getComputedStyle(element).fontSize]
        : [];
    }),
  );
  expect(fonts).toEqual([]);
}
