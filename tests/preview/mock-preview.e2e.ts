import { expect, test } from '@playwright/test';
import { ccittScanPdf } from '../fixtures/scan-layout';
import { advanceToMockConfirm } from '../helpers/mock-wizard';

test('a phone starts a Mock session, generates, reviews, saves and downloads a PDF', async ({
  page,
  request,
}) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 390, height: 844 });
  await expect((await request.get('/api/session')).json()).resolves.toMatchObject({
    preview: true,
    signedIn: false,
    aiReady: false,
  });
  expect((await request.post('/api/generate', { data: {} })).status()).toBe(401);
  await page.goto('/');
  await page.getByRole('link', { name: '로그인', exact: true }).click();
  await page.getByRole('button', { name: 'Mock 테스트 시작' }).click();
  await expect(page.getByRole('link', { name: 'Mock 테스트', exact: true })).toBeVisible();
  await page.getByRole('link', { name: '모의고사 만들기', exact: true }).click();
  await page.getByRole('button', { name: '예시 지문으로 체험', exact: true }).click();
  await advanceToMockConfirm(page);
  await expect(page.getByText('28문항 · 63점', { exact: true })).toBeVisible();

  const result = page.waitForResponse(
    (response) => new URL(response.url()).pathname === '/api/generate',
  );
  await page.getByRole('button', { name: '예시 문항 생성', exact: true }).click();
  expect(await (await result).json()).toMatchObject({
    exam: { generation: { model: 'mock/draft' } },
  });
  await expect(page.getByRole('progressbar', { name: '검토 진행' })).toHaveAttribute('max', '28');
  const preview = page.getByRole('button', { name: /PDF 미리보기/ });
  await expect(preview).toBeDisabled();
  const move = page.getByLabel('문항 이동', { exact: true });
  const warning = page.getByRole('button', { name: '문항 검토 후 경고 확인', exact: true });
  for (let number = 18; number <= 45; number++) {
    await move.selectOption({ label: number + '번' });
    await page.getByRole('checkbox', { name: '문제·정답·해설을 확인했어요' }).check();
    while (await warning.count()) await warning.first().click();
  }
  await expect(preview).toBeEnabled();
  await preview.click();
  const download = page.getByRole('button', { name: 'PDF 다운로드', exact: true });
  await expect(download).toBeEnabled({ timeout: 30_000 });
  const [file] = await Promise.all([page.waitForEvent('download'), download.click()]);
  expect(file.suggestedFilename()).toMatch(/학생용\.pdf$/);
  const reviewUrl = page.url().replace(/\/print$/, '');
  await page.goto(reviewUrl);
  await page.getByRole('button', { name: '내 시험지에 저장', exact: true }).click();
  await expect(page.getByText('내 시험지에 저장했습니다.')).toBeVisible();
  await page.getByRole('link', { name: '내 시험지', exact: true }).click();
  await expect(page).toHaveURL(/\/exams$/);
  await page.reload();
  await expect(
    page.getByRole('heading', { name: '작은 행동이 만드는 변화', exact: true }),
  ).toBeVisible();
  const otherTab = await page.context().newPage();
  await otherTab.goto('/exams');
  await expect(otherTab.getByRole('button', { name: '로그아웃', exact: true })).toBeVisible();
  await expect(
    otherTab.getByRole('heading', { name: '작은 행동이 만드는 변화', exact: true }),
  ).toHaveCount(0);
  await page.getByRole('button', { name: '로그아웃', exact: true }).click();
  await expect(page.getByRole('link', { name: '로그인', exact: true })).toBeVisible();
  await expect(page.getByText('작은 행동이 만드는 변화')).toHaveCount(0);
  await expect(otherTab.getByRole('link', { name: '로그인', exact: true }).first()).toBeVisible();
});

test('a phone can analyze a synthetic scan and keep its layout in this browser tab', async ({
  page,
}) => {
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/login');
  await page.getByRole('button', { name: 'Mock 테스트 시작' }).click();
  await expect(page.getByRole('link', { name: 'Mock 테스트', exact: true })).toBeVisible();
  await page.goto('/settings/layouts');
  await page.getByLabel('PDF 또는 사진').setInputFiles({
    name: 'synthetic-ccitt.pdf',
    mimeType: 'application/pdf',
    buffer: Buffer.from(await ccittScanPdf()),
  });
  await page.getByLabel('이 자료를 양식 측정에 사용할 권한이 있습니다.').check();
  await page.getByRole('button', { name: '양식 분석', exact: true }).click();
  await expect(page.getByRole('img', { name: '원본 시험지 첫 쪽' })).toBeVisible({
    timeout: 30_000,
  });
  const compare = page.getByRole('region', { name: '원본과 출력 비교' });
  await compare.getByLabel('양식 이름').fill('합성 휴대폰 양식');
  await compare.getByLabel('비교 화면과 확인이 필요한 값을 확인했어요.').check({ timeout: 30_000 });
  await compare.getByRole('button', { name: '이 양식 저장' }).click();
  await expect(page.getByText('합성 휴대폰 양식')).toBeVisible();
  await page.reload();
  await expect(page.getByText('합성 휴대폰 양식')).toBeVisible();
  await page.getByRole('button', { name: '합성 휴대폰 양식 삭제', exact: true }).click();
  await page.getByRole('button', { name: '삭제 확인', exact: true }).click();
  await expect(page.getByText('합성 휴대폰 양식')).toHaveCount(0);
});
