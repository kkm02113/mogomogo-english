import { test } from '@playwright/test';
import { mkdir, mkdtemp } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { trackPilotDownloads } from './downloads';
import { pilotOrigin, preparePilot } from './fixture';

test('W10a 강사 관찰 세션', async ({ page, context }) => {
  await preparePilot(page);
  const observer = await context.newPage();
  const output = new URL('../../outputs/w10a/observations/', import.meta.url);
  await mkdir(output, { recursive: true, mode: 0o700 });
  const directory = await mkdtemp(fileURLToPath(new URL('session-', output)));
  const finishExam = trackPilotDownloads(page, directory, 'pdf');
  const finishObservation = trackPilotDownloads(observer, directory, 'json');
  await observer.goto(new URL('./observer.html', import.meta.url).href);
  await page.goto(pilotOrigin);
  await page.bringToFront();
  await page.pause();
  await Promise.all([finishExam(), finishObservation()]);
  console.info('관찰 파일 저장 위치', directory);
});
