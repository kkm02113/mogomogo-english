import { reviewSample } from './helpers/review';
import { test, expect, type Page, type Route } from '@playwright/test';
import { readFile } from 'node:fs/promises';

test.setTimeout(120_000);
async function openReviewed(page: Page) {
  await page.goto('/mock/new');
  await page
    .getByRole('button', { name: /예시 시험지 열기/ })
    .first()
    .click();
  await reviewSample(page);
  await page.getByRole('button', { name: /PDF 미리보기/ }).click();
}
const downloadButton = (page: Page) => page.getByRole('button', { name: 'PDF 다운로드' });
async function holdFirstPdf(page: Page) {
  let release!: () => void;
  let received!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  const ready = new Promise<void>((resolve) => {
    received = resolve;
  });
  let held = false;
  await page.route('**/api/render', async (route: Route) => {
    if (held) return route.continue();
    held = true;
    const response = await route.fetch();
    expect(response.status()).toBe(200);
    expect(response.headers()['content-type']).toContain('application/pdf');
    received();
    await gate;
    // The request may have been aborted by the dialog while the real PDF was held.
    await route.fulfill({ response }).catch(() => {});
  });
  return { ready, release };
}

test('opening the reviewed PDF preview requests the canonical server PDF', async ({ page }) => {
  const requested = page.waitForRequest('**/api/render', { timeout: 15000 });
  await openReviewed(page);
  const request = await requested;
  expect(request.method()).toBe('POST');
  expect(request.postDataJSON().exam.schemaVersion).toBe(2);
  await expect(downloadButton(page)).toBeEnabled({ timeout: 30000 });
});

test('actual student, quick key and teacher page canvases download exactly their response bytes on a phone', async ({
  page,
}, testInfo) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const variants = [
    ['student', '학생용 시험지'],
    ['answer-key', '빠른 정답표'],
    ['teacher', '정답·해설'],
  ] as const;
  let requests = 0;
  page.on('request', (request) => {
    if (request.url().endsWith('/api/render')) requests++;
  });
  for (const [variant, label] of variants) {
    const responsePromise = page.waitForResponse(
      (response) =>
        response.url().endsWith('/api/render') &&
        response.request().postDataJSON().variant === variant,
    );
    if (variant === 'student') await openReviewed(page);
    else await page.getByRole('tab', { name: label }).click();
    const response = await responsePromise;
    expect(response.status()).toBe(200);
    expect(response.headers()['cache-control']).toContain('no-store');
    const bytes = await response.body();
    expect(bytes.subarray(0, 5).toString()).toBe('%PDF-');
    await expect(downloadButton(page)).toBeEnabled({ timeout: 30000 });
    await expect(page.getByRole('img', { name: 'PDF 1쪽', exact: true })).toBeVisible();
    const canvasHasInk = await page
      .locator('canvas')
      .first()
      .evaluate((canvas: HTMLCanvasElement) => {
        const pixels = canvas
          .getContext('2d')!
          .getImageData(0, 0, canvas.width, canvas.height).data;
        return pixels.some((value, index) => index % 4 !== 3 && value < 100);
      });
    expect(canvasHasInk).toBe(true);
    const count = requests;
    const downloaded = page.waitForEvent('download');
    await downloadButton(page).click();
    const download = await downloaded;
    const path = await download.path();
    expect(path).not.toBeNull();
    expect(await readFile(path!)).toEqual(bytes);
    expect(requests).toBe(count);
    await expect
      .poll(() => page.evaluate(() => document.documentElement.scrollWidth))
      .toBeLessThanOrEqual(390);
    await page.screenshot({ path: testInfo.outputPath(`w3-${variant}-390.png`) });
  }
  await page.getByLabel('화면 배율').selectOption('2');
  await expect(downloadButton(page)).toBeEnabled();
  await expect
    .poll(() => page.evaluate(() => document.documentElement.scrollWidth))
    .toBeLessThanOrEqual(390);
});

test('tab and local print changes discard old canvases and retain canonical settings without saving', async ({
  page,
}) => {
  let writes = 0;
  page.on('request', (request) => {
    if (request.url().endsWith('/api/exams') && request.method() === 'POST') writes++;
  });
  await openReviewed(page);
  await expect(downloadButton(page)).toBeEnabled({ timeout: 30000 });
  const held = await holdFirstPdf(page);
  await page.getByRole('tab', { name: '정답·해설' }).click();
  await expect(downloadButton(page)).toBeDisabled();
  await expect(page.locator('canvas')).toHaveCount(0);
  await held.ready;
  await page.getByText('인쇄 설정', { exact: true }).click();
  const request = page.waitForRequest(
    (request) =>
      request.url().endsWith('/api/render') && request.postDataJSON().exam.settings.paper === 'B4',
  );
  await page.getByRole('combobox', { name: '용지', exact: true }).selectOption('B4');
  const body = (await request).postDataJSON();
  expect(body.profile.page.widthMm).toBe(257);
  expect(body.profile.page.heightMm).toBe(364);
  expect(body.variant).toBe('teacher');
  held.release();
  await expect(downloadButton(page)).toBeEnabled({ timeout: 30000 });
  await expect(page.getByRole('tab', { name: '정답·해설' })).toHaveAttribute(
    'aria-selected',
    'true',
  );
  await page.getByRole('combobox', { name: '단 수', exact: true }).selectOption('1');
  await expect(downloadButton(page)).toBeDisabled();
  await expect(downloadButton(page)).toBeEnabled({ timeout: 30000 });
  expect(writes).toBe(0);
});

for (const action of ['close', 'logout'] as const) {
  test(`a real PDF arriving after ${action} cannot restore preview or download`, async ({
    page,
  }) => {
    await page.route('**/api/session', (route) =>
      route.fulfill({ json: { aiReady: false, signedIn: true, email: 'teacher@example.com' } }),
    );
    await page.route('**/api/exams', (route) => route.fulfill({ json: { exams: [] } }));
    const held = await holdFirstPdf(page);
    let downloads = 0;
    page.on('download', () => downloads++);
    await openReviewed(page);
    await held.ready;
    if (action === 'close') await page.getByRole('button', { name: '미리보기 닫기' }).click();
    else
      await page
        .locator('button.account-button')
        .evaluate((button: HTMLButtonElement) => button.click());
    held.release();
    await expect(page.getByRole('region', { name: '출력 미리보기', exact: true })).toHaveCount(0);
    await expect(page.locator('canvas')).toHaveCount(0);
    await expect(downloadButton(page)).toHaveCount(0);
    if (action === 'logout')
      await expect(page.getByRole('button', { name: /PDF 미리보기/ })).toHaveCount(0);
    expect(downloads).toBe(0);
  });
}

test('render failure gives a Korean retry and keeps download locked until real PDF pages are ready', async ({
  page,
}) => {
  let failed = false;
  await page.route('**/api/render', (route) => {
    if (failed) return route.continue();
    failed = true;
    return route.fulfill({ status: 503, json: { error: '일시적인 오류' } });
  });
  await openReviewed(page);
  await expect(
    page.getByRole('region', { name: '출력 미리보기', exact: true }).getByRole('alert'),
  ).toContainText('PDF를 만들지 못했습니다');
  await expect(downloadButton(page)).toBeDisabled();
  await page.getByRole('button', { name: '다시 시도' }).click();
  await expect(downloadButton(page)).toBeEnabled({ timeout: 30000 });
  await expect(page.getByRole('img', { name: 'PDF 1쪽', exact: true })).toBeVisible();
});

test('header, family, points and student fields apply locally and restore when preview reopens', async ({
  page,
}) => {
  await openReviewed(page);
  await expect(downloadButton(page)).toBeEnabled({ timeout: 30000 });
  await page.getByText('인쇄 설정', { exact: true }).click();
  async function change(action: () => Promise<unknown>) {
    const requested = page.waitForRequest('**/api/render');
    await action();
    const body = (await requested).postDataJSON();
    await expect(downloadButton(page)).toBeEnabled({ timeout: 30000 });
    return body;
  }
  await change(() => page.getByLabel('학원명', { exact: true }).fill('합성 학원'));
  await change(() => page.getByRole('combobox', { name: '학년', exact: true }).selectOption('3'));
  await change(() => page.getByLabel('회차', { exact: true }).fill('7'));
  await change(() =>
    page.getByRole('combobox', { name: '양식', exact: true }).selectOption('worksheet'),
  );
  await change(() => page.getByLabel('배점 표시', { exact: true }).uncheck());
  await change(() => page.getByLabel('이름', { exact: true }).uncheck());
  const body = await change(() => page.getByLabel('학생 정보란 표시', { exact: true }).uncheck());
  expect(body.exam.settings).toMatchObject({
    academyName: '합성 학원',
    grade: 3,
    round: 7,
    showPoints: false,
  });
  expect(body.profile).toMatchObject({
    family: 'worksheet',
    points: { format: 'none' },
    studentBox: { show: false, fields: ['class', 'number'] },
  });
  await page.getByRole('button', { name: '미리보기 닫기' }).click();
  const reopened = page.waitForRequest('**/api/render');
  await page.getByRole('button', { name: /PDF 미리보기/ }).click();
  const original = (await reopened).postDataJSON();
  expect(original.exam.settings.academyName).toBe('합성 학원');
  expect(original.exam.settings.grade).toBe(3);
  expect(original.exam.settings.round).toBe(7);
  expect(original.profile.family).toBe('worksheet');
  await expect(downloadButton(page)).toBeEnabled({ timeout: 30000 });
});
