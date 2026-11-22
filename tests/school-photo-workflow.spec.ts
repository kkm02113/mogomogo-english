import { createCanvas } from '@napi-rs/canvas';
import { expect, test, type Page } from '@playwright/test';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { createRenderHandler } from '../lib/render/handler';
import { renderExamPdf } from '../lib/render/server';
import type { ExamV2 } from '../lib/domain/exam-v2';
import { mockTeacher } from './helpers/mock-generation';

const passage =
  'Garden volunteers recorded soil temperatures near the fountain each morning. Students compared the readings with notes from a nearby greenhouse. The readings helped them select a sheltered place for seedlings.';

function photo(rotation: 90 | 180 | 270) {
  const sideways = rotation !== 180;
  const canvas = createCanvas(sideways ? 600 : 900, sideways ? 900 : 600);
  const context = canvas.getContext('2d');
  context.fillStyle = 'white';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.translate(canvas.width / 2, canvas.height / 2);
  context.rotate((rotation * Math.PI) / 180);
  context.fillStyle = `rgb(${rotation / 2}, 30, 80)`;
  context.fillRect(-420, -270, 36, 36);
  context.fillStyle = 'black';
  context.font = '28px sans-serif';
  for (const [index, line] of passage.split('. ').entries())
    context.fillText(line.replace(/\.$/, '') + '.', -390, -130 + index * 74, 780);
  return {
    name: `synthetic-${rotation}.png`,
    mimeType: 'image/png',
    buffer: canvas.toBuffer('image/png'),
  };
}

async function capture(page: Page, name: string) {
  const folder = process.env.SCHOOL_PHOTO_CAPTURE_DIR;
  if (!folder) return;
  await mkdir(folder, { recursive: true });
  await page.screenshot({ path: join(folder, name + '.png') });
}

test('three sideways or upside-down photos can be rotated and confirmed passages print from the shared review', async ({
  page,
}) => {
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 390, height: 844 });
  const generation = await mockTeacher(page);
  await page.route('**/school-ocr/worker.min.js', (route) =>
    route.fulfill({
      contentType: 'application/javascript',
      body: `
        const passages = ${JSON.stringify({
          45: passage,
          90: passage.replace('fountain', 'meadow'),
          135: passage.replace('fountain', 'orchard'),
        })};
        self.onmessage = async ({ data: { workerId, jobId, action, payload } }) => {
          let data = {};
          if (action === 'recognize') {
            const image = await createImageBitmap(new Blob([payload.image], { type: 'image/png' }));
            const canvas = new OffscreenCanvas(image.width, image.height);
            const context = canvas.getContext('2d');
            context.drawImage(image, 0, 0);
            image.close();
            const [red, green, blue] = context.getImageData(45, 45, 1, 1).data;
            const text = (green === 30 && blue === 80 && passages[red]) || '';
            data = { text, confidence: text ? 95 : 0, blocks: null };
          }
          self.postMessage({ workerId, jobId, action, status: 'resolve', data });
        };
      `,
    }),
  );
  let printed: ExamV2 | undefined;
  const render = createRenderHandler({
    authenticate: async () => {},
    render: async (exam, ...options) => {
      printed = exam;
      return renderExamPdf(exam, ...options);
    },
  });
  await page.route('**/api/render', async (route) => {
    const request = route.request();
    const response = await render(
      new Request(request.url(), {
        method: 'POST',
        headers: request.headers(),
        body: request.postData(),
      }),
    );
    await route.fulfill({
      status: response.status,
      headers: Object.fromEntries(response.headers),
      body: Buffer.from(await response.arrayBuffer()),
    });
  });
  const externalCalls: string[] = [];
  page.on('request', (request) => {
    const { hostname } = new URL(request.url());
    if (hostname && hostname !== 'localhost') externalCalls.push(hostname);
  });
  await page.goto('/school');
  const files = page.getByLabel('사진 선택', { exact: true });
  const rights = page.getByRole('checkbox', { name: /이 사진을 내신 대비 자료로 사용할 권한/ });
  const extract = page.getByRole('button', { name: '사진에서 지문 추출', exact: true });
  const generate = page.getByRole('button', { name: '기초 복습 예시 만들기', exact: true });
  const primaryBounds = await generate.boundingBox();
  expect(primaryBounds?.width).toBeGreaterThanOrEqual(351);
  expect(primaryBounds?.height).toBeGreaterThanOrEqual(48);
  await files.setInputFiles([photo(90), photo(180)]);
  await expect(extract).toBeDisabled();
  await rights.check();
  await files.setInputFiles(photo(270));
  await expect(rights).not.toBeChecked();
  await expect(extract).toBeDisabled();
  await expect(page.locator('.school-photo')).toHaveCount(3);
  await page.getByRole('button', { name: '원본 크게 보기' }).first().click();
  await expect(page.getByRole('dialog').getByRole('img')).toBeVisible();
  await page.getByRole('button', { name: '원본 닫기' }).click();
  await page.locator('.school-photo').first().getByRole('button', { name: '왼쪽 90°' }).click();
  await expect(page.locator('.school-photo').first().getByText('회전 270°')).toBeVisible();
  await expect(generate).toBeDisabled();
  await rights.check();
  await extract.click();
  await expect(page.locator('.school-passage')).toHaveCount(3);
  await expect(page.locator('.school-photo').nth(1)).toContainText('회전 180°');
  await expect(page.locator('.school-photo').nth(2)).toContainText('회전 90°');
  const imported = page.locator('.school-passage').filter({ hasText: '지문 · synthetic-90.png' });
  const field = imported.getByRole('textbox');
  await expect(field).toHaveValue(passage);
  const confirmed = imported.getByRole('checkbox', { name: '이 지문을 확인했어요' });
  await confirmed.check();
  const edited = passage.replace('fountain', 'workshop');
  await field.fill(edited);
  await expect(confirmed).not.toBeChecked();
  await expect(generate).toBeDisabled();
  await confirmed.check();
  await expect(generate).toBeEnabled();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await imported.scrollIntoViewIfNeeded();
  await capture(page, 'mobile-confirmed-passage');
  await files.setInputFiles({ ...photo(90), name: 'additional.png' });
  await rights.check();
  await extract.click();
  await expect(page.locator('.school-passage')).toHaveCount(4);
  await expect(field).toHaveValue(edited);
  await expect(confirmed).toBeChecked();
  await generate.click();
  await expect(page.getByRole('status').filter({ hasText: '기초 복습 예시입니다' })).toBeVisible();
  await page.getByRole('button', { name: '내신 대비로', exact: true }).click();
  await expect(field).toHaveValue(edited);
  await expect(confirmed).toBeChecked();
  await generate.click();
  const output = page.getByRole('button', { name: 'PDF 미리보기', exact: true });
  await expect(output).toBeDisabled();
  const move = page.getByRole('combobox', { name: '문항 이동', exact: true });
  await move.selectOption({ label: '3번' });
  await expect(page.getByText(/^채점 기준\s+3점:/).filter({ visible: true })).toBeVisible();
  await capture(page, 'mobile-written-question');
  for (const label of ['1번', '2번', '3번']) {
    await move.selectOption({ label });
    await page.getByRole('checkbox', { name: '문제·정답·해설을 확인했어요' }).check();
  }
  await expect(output).toBeEnabled();
  await output.click();
  const download = page.getByRole('button', { name: 'PDF 다운로드', exact: true });
  await expect(download).toBeEnabled({ timeout: 30_000 });
  await capture(page, 'mobile-student-pdf');
  const [file] = await Promise.all([page.waitForEvent('download'), download.click()]);
  expect(file.suggestedFilename()).toMatch(/학생용\.pdf$/);
  expect(printed?.passages[0].segments[0].text).toBe(edited);
  expect(printed?.passages).toHaveLength(1);
  expect(
    printed?.questions.filter((q) => q.typeId === 'legacy' && q.assessment?.kind === 'short'),
  ).toHaveLength(2);
  expect(generation.received).toHaveLength(0);
  expect(externalCalls).toEqual([]);
});

test('bundled browser OCR reads a sideways synthetic image using local assets', async ({
  page,
}) => {
  test.setTimeout(120_000);
  await mockTeacher(page);
  const external: string[] = [];
  page.on('request', (request) => {
    const { hostname } = new URL(request.url());
    if (hostname && hostname !== 'localhost') external.push(hostname);
  });
  await page.goto('/school');
  await page.getByLabel('사진 선택', { exact: true }).setInputFiles(photo(90));
  await page.getByRole('checkbox', { name: /이 사진을 내신 대비 자료로 사용할 권한/ }).check();
  await page.getByRole('button', { name: '사진에서 지문 추출', exact: true }).click();
  await expect(page.locator('.school-photo')).toContainText('회전 270°', { timeout: 85_000 });
  await expect(
    page.locator('.school-passage textarea').filter({ visible: true }).first(),
  ).toHaveValue(/volunteers\s+recorded\s+soil\s+temperatures/i);
  expect(external).toEqual([]);
});
