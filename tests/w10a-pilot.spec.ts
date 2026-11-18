import { mkdir, readFile } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';
import { trackPilotDownloads } from '../scripts/w10a/downloads';
import { pilotOrigin, preparePilot } from '../scripts/w10a/fixture';
import { advanceToMockConfirm } from './helpers/mock-wizard';

const observerUrl = new URL('../scripts/w10a/observer.html', import.meta.url).href;
const evidenceDir = process.env.W10A_CAPTURE_DIR;

async function capture(page: Page, name: string) {
  if (!evidenceDir) return;
  await mkdir(evidenceDir, { recursive: true });
  await page.screenshot({ path: evidenceDir + '/' + name + '.png', animations: 'disabled' });
}

test('W10a rehearses the supported 25 questions through review and retains a real PDF', async ({
  page,
  context,
}, testInfo) => {
  test.setTimeout(180_000);
  const finish = trackPilotDownloads(page, testInfo.outputDir, 'pdf');
  await page.setViewportSize({ width: 1366, height: 900 });
  const teacher = await preparePilot(page);
  await page.goto(pilotOrigin + '/mock/new');
  const next = page.getByRole('button', { name: '구성표로' });
  await expect(next).toBeDisabled();
  await expect(next).toHaveAttribute('aria-describedby', 'mock-step-issues');
  await page.getByRole('button', { name: '예시 지문으로 체험', exact: true }).click();
  await advanceToMockConfirm(page);
  await expect(page.getByText('25문항 · 57점', { exact: true })).toBeVisible();
  await capture(page, 'w10a-01-mock-confirm');
  await page.getByRole('button', { name: '예시 문항 생성', exact: true }).click();

  await expect(page.getByRole('progressbar', { name: '검토 진행' })).toHaveAttribute('max', '25');
  expect(teacher.results).toEqual([{ count: 25, partial: false, model: 'mock/draft' }]);
  const preview = page.getByRole('button', { name: /PDF 미리보기/ });
  await expect(preview).toBeDisabled();
  await page.getByRole('button', { name: '문항 수정', exact: true }).click();
  const prompt = page.getByLabel('문제', { exact: true });
  await prompt.fill((await prompt.inputValue()) + ' [합성 리허설]');
  await page.getByRole('button', { name: '수정 닫기', exact: true }).click();
  const warning = page.getByRole('button', { name: '문항 검토 후 경고 확인', exact: true });
  const move = page.getByLabel('문항 이동', { exact: true });
  const ids = await move
    .locator('option')
    .evaluateAll((options) => options.map((option) => (option as HTMLOptionElement).value));
  for (const id of ids) {
    await move.selectOption(id);
    await page.getByRole('checkbox', { name: '문제·정답·해설을 확인했어요' }).check();
    while (await warning.count()) await warning.first().click();
  }
  await expect(preview).toBeEnabled();
  await capture(page, 'w10a-02-reviewed');
  await preview.click();
  const download = page.getByRole('button', { name: 'PDF 다운로드', exact: true });
  await expect(download).toHaveAttribute('aria-busy', 'true');
  await expect(download).toBeDisabled();
  await expect(download).toBeEnabled({ timeout: 30_000 });
  await Promise.all([page.waitForEvent('download'), download.click()]);
  await capture(page, 'w10a-03-first-pdf');
  await finish();
  await context.close();
  expect((await readFile(testInfo.outputPath('exam-01.pdf'))).subarray(0, 5).toString()).toBe(
    '%PDF-',
  );
});

test('observer records first PDF time and omits comparison unless consent is active', async ({
  page,
  context,
}, testInfo) => {
  const finish = trackPilotDownloads(page, testInfo.outputDir, 'json');
  await page.goto(observerUrl);
  const exportButton = page.getByRole('button', { name: '관찰 기록 JSON 다운로드' });
  await expect(exportButton).toBeDisabled();
  for (const name of [
    '관찰 시작',
    '지문 준비 완료',
    '구성표 확인 완료',
    '생성 결과 열림',
    '문항과 경고 확인 완료',
    '첫 PDF 다운로드 완료',
  ]) {
    await page.getByRole('button', { name, exact: true }).click();
  }
  await page.getByLabel('수정한 문항 수').fill('1');
  await page.getByLabel('발견한 정답 오류 수').fill('1');
  await page.getByLabel('다음에도 사용할 의향').selectOption('미응답');
  await page.getByLabel('유료 사용 의향').selectOption('미응답');
  await page.getByRole('checkbox', { name: '구성표', exact: true }).check();
  const consent = page.getByRole('checkbox', { name: /내보내기에 동의/ });
  await consent.check();
  await page.getByLabel('수정 전 정답 오류 수').fill('1');
  await page.getByLabel('수정 후 남은 정답 오류 수').fill('0');
  const exportResult = async () => {
    const [file] = await Promise.all([page.waitForEvent('download'), exportButton.click()]);
    return JSON.parse(await readFile((await file.path())!, 'utf8'));
  };
  expect((await exportResult()).comparison).toEqual({
    beforeAnswerErrors: 1,
    afterAnswerErrors: 0,
  });
  await consent.uncheck();
  const result = await exportResult();
  expect(result).toMatchObject({
    mode: 'mock',
    outcome: 'completed',
    modifiedQuestions: 1,
    answerErrors: 1,
    blockedStages: ['blueprint'],
  });
  expect(result.firstPdfSeconds).toBe(result.stageSeconds.firstPdf);
  expect(result).not.toHaveProperty('comparison');
  await capture(page, 'w10a-04-observer');
  await finish();
  await context.close();
  const saved = (number: string) =>
    readFile(testInfo.outputPath('observation-' + number + '.json'), 'utf8').then(JSON.parse);
  expect((await saved('01')).comparison).toEqual({ beforeAnswerErrors: 1, afterAnswerErrors: 0 });
  expect(await saved('02')).toEqual(result);
});

test('the built application sends browser hardening headers on pages and API responses', async ({
  request,
}) => {
  for (const path of ['/', '/api/exams']) {
    const response = await request.get(path);
    const headers = response.headers();
    expect(headers['content-security-policy']).toContain("frame-ancestors 'none'");
    expect(headers['x-content-type-options']).toBe('nosniff');
    expect(headers['x-frame-options']).toBe('DENY');
    expect(headers['x-powered-by']).toBeUndefined();
  }
});
