import { test, expect, type Page } from '@playwright/test';
import { mockTeacher, wizardPassage } from './helpers/mock-generation';

const id = '11111111-1111-4111-8111-111111111111';
const editor = '지문 텍스트 직접 입력 또는 추출 결과 수정';

async function pendingUpload(page: Page, cleanupFails = false) {
  await mockTeacher(page);
  let deleted = 0;
  let release!: () => void;
  let requested!: () => void;
  const ready = new Promise<void>((resolve) => {
    requested = resolve;
  });
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route('**/api/references/upload-url', (route) =>
    route.fulfill({
      json: { id, path: 'teacher/synthetic.txt', token: 'synthetic-upload-token' },
    }),
  );
  await page.route('**/storage/v1/object/upload/sign/**', (route) =>
    route.fulfill({ json: { Key: 'teacher/synthetic.txt' } }),
  );
  await page.route(`**/api/references/${id}/extract`, async (route) => {
    requested();
    await held;
    await route.fulfill({
      json: { paragraphs: [{ ordinal: 0, page: null, text: wizardPassage }], warnings: [] },
    });
  });
  await page.route(`**/api/references?id=${id}`, (route) => {
    deleted++;
    return route.fulfill(
      cleanupFails
        ? { status: 503, json: { error: '합성 정리 실패' } }
        : { json: { deleted: true } },
    );
  });
  await page.goto('/mock/new');
  await page.getByRole('button', { name: '지문 추가', exact: true }).click();
  await page.getByLabel(editor).fill(wizardPassage + 'Second.');
  await page.getByRole('button', { name: '지문 1 편집', exact: true }).click();
  await page.getByLabel('지문 또는 시험 파일 선택').setInputFiles({
    name: 'synthetic.txt',
    mimeType: 'text/plain',
    buffer: Buffer.from(wizardPassage),
  });
  await page
    .getByRole('checkbox', {
      name: '자료의 보관과 AI 전송 권한이 있으며 학생 개인정보를 제거했습니다.',
    })
    .check();
  await page.getByRole('button', { name: '파일에서 지문 추출', exact: true }).click();
  await ready;
  return { release, deleted: () => deleted };
}

for (const action of ['switch', 'add', 'leave']) {
  test(`temporary extraction is discarded after ${action} without restoring its passage UI`, async ({
    page,
  }) => {
    const upload = await pendingUpload(page);
    if (action === 'switch')
      await page.getByRole('button', { name: '지문 2 편집', exact: true }).click();
    else if (action === 'add')
      await page.getByRole('button', { name: '지문 추가', exact: true }).click();
    else await page.getByRole('link', { name: '내신 대비', exact: true }).click();
    upload.release();
    await expect.poll(upload.deleted).toBe(1);
    if (action === 'leave') await page.getByRole('link', { name: '모의고사', exact: true }).click();
    await expect(page.getByRole('button', { name: '선택한 문단을 지문으로 사용' })).toHaveCount(0);
    await page.getByRole('button', { name: '지문 1 편집', exact: true }).click();
    await expect(page.getByLabel(editor)).toHaveValue('');
    await page.getByRole('button', { name: '지문 2 편집', exact: true }).click();
    await expect(page.getByLabel(editor)).toHaveValue(wizardPassage + 'Second.');
  });
}

test('cleanup failure after switching passages alerts the same account without restoring old data', async ({
  page,
}) => {
  const upload = await pendingUpload(page, true);
  await page.getByRole('button', { name: '지문 2 편집', exact: true }).click();
  upload.release();
  await expect(
    page.getByText('임시 원본을 자동 삭제하지 못했습니다. 교사 자료함에서 삭제해 주세요.', {
      exact: true,
    }),
  ).toBeVisible();
  expect(upload.deleted()).toBe(1);
  await expect(page.getByLabel(editor)).toHaveValue(wizardPassage + 'Second.');
});

test('an extraction completing after logout does not send a cleanup request in a new account epoch', async ({
  page,
}) => {
  const upload = await pendingUpload(page);
  await page.getByRole('button', { name: '로그아웃', exact: true }).click();
  await expect(page).toHaveURL(/\/$/);
  const response = page.waitForResponse(`**/api/references/${id}/extract`);
  upload.release();
  await response;
  await page.getByRole('link', { name: '모의고사', exact: true }).click();
  await expect(page.getByLabel(editor)).toHaveValue('');
  expect(upload.deleted()).toBe(0);
  await expect(page.getByText(/임시 원본을 자동 삭제하지 못했습니다/)).toHaveCount(0);
});
