import { mkdir, readFile } from 'node:fs/promises';
import { DOMMatrix, ImageData, Path2D } from '@napi-rs/canvas';
import { expect, test, type Page } from '@playwright/test';
import { readTextPdf } from '../lib/format-import/text-pdf';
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

test('W10a rehearses all 28 questions through review and retains a real PDF', async ({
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
  await expect(page.getByText('28문항 · 63점', { exact: true })).toBeVisible();
  await capture(page, 'w10a-01-mock-confirm');
  await page.getByRole('button', { name: '예시 문항 생성', exact: true }).click();

  await expect(page.getByRole('progressbar', { name: '검토 진행' })).toHaveAttribute('max', '28');
  expect(teacher.results).toEqual([{ count: 28, partial: false, model: 'mock/draft' }]);
  expect(teacher.received[0].slots.filter(({ number }) => [25, 27, 28].includes(number))).toEqual([
    expect.objectContaining({ number: 25, typeId: 'chart' }),
    expect.objectContaining({ number: 27, typeId: 'notice_mismatch' }),
    expect.objectContaining({ number: 28, typeId: 'notice_match' }),
  ]);
  const preview = page.getByRole('button', { name: /PDF 미리보기/ });
  await expect(preview).toBeDisabled();
  await page.getByRole('button', { name: '문항 수정', exact: true }).click();
  const prompt = page.getByLabel('문제', { exact: true });
  await prompt.fill((await prompt.inputValue()) + ' [합성 리허설]');
  await page.getByRole('button', { name: '수정 닫기', exact: true }).click();
  const warning = page.getByRole('button', { name: '문항 검토 후 경고 확인', exact: true });
  const move = page.getByLabel('문항 이동', { exact: true });
  const numbers = Array.from({ length: 28 }, (_, index) => String(18 + index));
  const labels = numbers.map((number) => number + '번');
  await expect(move.locator('option')).toHaveText(labels);
  for (const label of labels) {
    await expect(preview).toBeDisabled();
    await move.selectOption({ label });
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
  const pdf = await readFile(testInfo.outputPath('exam-01.pdf'));
  expect(pdf.subarray(0, 5).toString()).toBe('%PDF-');
  Object.assign(globalThis, { DOMMatrix, ImageData, Path2D });
  const { pages } = await readTextPdf(pdf);
  for (const { width, height } of pages) {
    expect(width).toBeCloseTo((210 * 72) / 25.4, 1);
    expect(height).toBeCloseTo((297 * 72) / 25.4, 1);
  }
  const lines = pages.flatMap((pdfPage) => pdfPage.lines.map((line) => line.text));
  const printedNumbers = lines.flatMap((line) => /^([0-9]{2})\.(?:\s|$)/.exec(line)?.[1] ?? []);
  expect(printedNumbers).toEqual(numbers);
  expect(lines.join(' ')).toContain('[합성 리허설]');
});

test('observer accepts counts through 28, records first PDF time and respects consent', async ({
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
  await page.getByLabel('다음에도 사용할 의향').selectOption('미응답');
  await page.getByLabel('유료 사용 의향').selectOption('미응답');
  await page.getByRole('checkbox', { name: '구성표', exact: true }).check();
  const consent = page.getByRole('checkbox', { name: /내보내기에 동의/ });
  await consent.check();
  for (const name of [
    '수정한 문항 수',
    '발견한 정답 오류 수',
    '수정 전 정답 오류 수',
    '수정 후 남은 정답 오류 수',
  ]) {
    const count = page.getByLabel(name, { exact: true });
    await count.fill('29');
    expect(await count.evaluate((field: HTMLInputElement) => field.validity.rangeOverflow)).toBe(
      true,
    );
    await count.fill('28');
    expect(await count.evaluate((field: HTMLInputElement) => field.validity.valid)).toBe(true);
  }
  await page.getByLabel('수정 후 남은 정답 오류 수').fill('0');
  const exportResult = async () => {
    const [file] = await Promise.all([page.waitForEvent('download'), exportButton.click()]);
    return JSON.parse(await readFile((await file.path())!, 'utf8'));
  };
  expect((await exportResult()).comparison).toEqual({
    beforeAnswerErrors: 28,
    afterAnswerErrors: 0,
  });
  await consent.uncheck();
  const result = await exportResult();
  expect(result).toMatchObject({
    mode: 'mock',
    outcome: 'completed',
    modifiedQuestions: 28,
    answerErrors: 28,
    blockedStages: ['blueprint'],
  });
  expect(result.firstPdfSeconds).toBe(result.stageSeconds.firstPdf);
  expect(result).not.toHaveProperty('comparison');
  await capture(page, 'w10a-04-observer');
  await finish();
  await context.close();
  const saved = (number: string) =>
    readFile(testInfo.outputPath('observation-' + number + '.json'), 'utf8').then(JSON.parse);
  expect((await saved('01')).comparison).toEqual({ beforeAnswerErrors: 28, afterAnswerErrors: 0 });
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
