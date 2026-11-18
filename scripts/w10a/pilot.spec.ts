import { test } from '@playwright/test';
import { pilotOrigin, preparePilot } from './fixture';

test('W10a 강사 관찰 세션', async ({ page, context }) => {
  await preparePilot(page);
  const observer = await context.newPage();
  await observer.goto(new URL('./observer.html', import.meta.url).href);
  await page.goto(pilotOrigin);
  await page.bringToFront();
  await page.pause();
});
