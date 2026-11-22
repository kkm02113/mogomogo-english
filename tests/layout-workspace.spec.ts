import { mkdir, readFile } from 'node:fs/promises';
import { expect, test, type Route } from '@playwright/test';
import { PDFDocument } from 'pdf-lib';
import { createLayoutAnalysisHandler } from '../lib/format-import/layout-analysis';
import { createLayoutHandlers } from '../lib/format-import/layout-handler';
import type { SavedLayout } from '../lib/format-import/layout-workspace';
import { ApiError } from '../lib/http';
import { createRenderHandler } from '../lib/render/handler';
import { renderExamPdf } from '../lib/render/server';
import { createSampleExam } from '../lib/sample';
import { ccittScanPdf } from './fixtures/scan-layout';
import { mockTeacher } from './helpers/mock-generation';

function requestOf(route: Route) {
  const req = route.request();
  return new Request(req.url(), {
    method: req.method(),
    headers: req.headers(),
    body: req.postData(),
  });
}
async function send(route: Route, response: Response) {
  await route.fulfill({
    status: response.status,
    headers: Object.fromEntries(response.headers),
    body: Buffer.from(await response.arrayBuffer()),
  });
}

test('choosing a different original requires a new rights confirmation', async ({ page }) => {
  await mockTeacher(page);
  await page.route('**/api/layout-profiles', (route) => route.fulfill({ json: { layouts: [] } }));
  await page.goto('/settings/layouts');
  const original = page.getByLabel('PDF 또는 사진');
  const rights = page.getByLabel('이 자료를 양식 측정에 사용할 권한이 있습니다.');
  const analyze = page.getByRole('button', { name: '양식 분석', exact: true });
  const pdf = await PDFDocument.create();
  pdf.addPage();
  const buffer = Buffer.from(await pdf.save());
  await original.setInputFiles({ name: 'first.pdf', mimeType: 'application/pdf', buffer });
  await rights.check();
  await expect(analyze).toBeEnabled();
  await original.setInputFiles({ name: 'second.pdf', mimeType: 'application/pdf', buffer });
  await expect(rights).not.toBeChecked();
  await expect(analyze).toBeDisabled();
});

test('teacher overlays a scan, corrects and confirms rules, then prints with the saved layout', async ({
  page,
}) => {
  test.setTimeout(90000);
  await page.setViewportSize({ width: 390, height: 844 });
  await mockTeacher(page);
  const captured = process.env.W11_LAYOUT_CAPTURE_DIR;
  const layouts = new Map<string, SavedLayout>();
  const handlers = createLayoutHandlers(async () => ({
    list: async () => [...layouts.values()],
    save: async ({ id, name, profile }) => {
      const layout = { id, name, profile };
      layouts.set(id, layout);
      return layout;
    },
    remove: async (id) => layouts.delete(id),
  }));
  await page.route('**/api/layout-profiles', async (route) => {
    const method = route.request().method();
    await send(
      route,
      method === 'GET'
        ? await handlers.GET()
        : method === 'POST'
          ? await handlers.POST(requestOf(route))
          : await handlers.DELETE(requestOf(route)),
    );
  });
  const analyze = createLayoutAnalysisHandler(async () => {});
  await page.route('**/api/layout-profiles/analyze', async (route) =>
    send(route, await analyze(requestOf(route))),
  );
  const selected: string[] = [];
  const render = createRenderHandler({
    authenticate: async () => {},
    loadLayout: async (id) => {
      const result = layouts.get(id);
      if (!result) throw new ApiError('저장한 양식을 찾을 수 없습니다.', 404);
      selected.push(id);
      return result.profile;
    },
    render: renderExamPdf,
  });
  await page.route('**/api/render', async (route) => send(route, await render(requestOf(route))));

  await page.goto('/settings');
  await page.getByRole('link', { name: '시험지 양식 가져오기' }).click();
  const analyzeButton = page.getByRole('button', { name: '양식 분석', exact: true });
  await page.getByLabel('PDF 또는 사진').setInputFiles({
    name: 'synthetic-ccitt.pdf',
    mimeType: 'application/pdf',
    buffer: Buffer.from(await ccittScanPdf()),
  });
  await expect(analyzeButton).toBeDisabled();
  await page.getByLabel('이 자료를 양식 측정에 사용할 권한이 있습니다.').check();
  await analyzeButton.click();
  await expect(page.getByRole('img', { name: '원본 시험지 첫 쪽' })).toBeVisible({
    timeout: 30000,
  });
  const compare = page.getByRole('region', { name: '원본과 출력 비교' });
  const approve = compare.getByLabel('비교 화면과 확인이 필요한 값을 확인했어요.');
  await expect(approve).toBeEnabled({ timeout: 30000 });
  await expect(compare.locator('canvas')).toHaveCount(1);
  const overlay = compare.getByRole('button', { name: '겹쳐 보기' });
  if (captured) {
    await mkdir(captured, { recursive: true });
    await overlay.scrollIntoViewIfNeeded();
    await page.screenshot({ path: captured + '/compare-390.png', animations: 'disabled' });
  }
  await overlay.click();
  await expect(overlay).toHaveAttribute('aria-pressed', 'true');
  if (captured) {
    await mkdir(captured, { recursive: true });
    await overlay.scrollIntoViewIfNeeded();
    await page.screenshot({ path: captured + '/overlay-390.png', animations: 'disabled' });
  }
  await compare.getByLabel(/왼쪽 여백/).fill('20');
  await compare.getByLabel(/용지 너비/).fill('216');
  await compare.getByLabel(/용지 높이/).fill('279');
  await expect(compare.getByText(/확인 필요 · 신뢰도/).first()).toBeVisible();
  await compare.getByText('글자·표기·머리말 보정', { exact: true }).click();
  await compare.getByRole('button', { name: '2번째 줄 삭제' }).click();
  await compare.getByRole('button', { name: '머리말 줄 추가' }).click();
  await compare
    .getByRole('group', { name: '학생 정보 항목' })
    .getByLabel('반', { exact: true })
    .uncheck();
  await compare.getByLabel('양식 이름').fill('합성 모의고사 양식');
  const save = compare.getByRole('button', { name: '이 양식 저장' });
  await expect(save).toBeDisabled();
  await approve.check({ timeout: 30000 });
  await save.click();
  await expect(
    page.getByText('양식을 저장했습니다. 시험지 출력에서 선택할 수 있습니다.'),
  ).toBeVisible();
  await expect(compare).toHaveCount(0);
  expect(layouts.size).toBe(1);
  const layout = [...layouts.values()][0];
  expect(layout.profile.page.margin.left).toBe(20);
  expect(layout.profile.header.lines[1].template).toBe('{학원명}');
  expect(layout.profile.studentBox.fields).not.toContain('class');
  expect(JSON.stringify(layout)).not.toContain('data:image');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);

  const sample = createSampleExam();
  const reviewed = {
    ...sample,
    questions: sample.questions.map((question) => ({ ...question, reviewed: true })),
  };
  await page.route('**/api/exams', (route) => route.fulfill({ json: { exams: [reviewed] } }));
  await page.goto('/exams/' + reviewed.id + '/print');
  const download = page.getByRole('button', { name: 'PDF 다운로드', exact: true });
  await expect(download).toBeEnabled({ timeout: 30000 });
  await page.getByText('인쇄 설정', { exact: true }).click();
  const paper = page.getByRole('combobox', { name: '용지', exact: true });
  await paper.selectOption('B4');
  await expect(download).toBeEnabled({ timeout: 30000 });
  await page.getByText('저장한 양식', { exact: true }).click();
  await page.getByRole('combobox', { name: '출력 양식', exact: true }).selectOption(layout.id);
  await expect.poll(() => selected).toContain(layout.id);
  await expect(download).toBeEnabled({ timeout: 30000 });
  await expect(paper.locator('option:checked')).toHaveText('216 × 279mm');
  if (captured) {
    await paper.scrollIntoViewIfNeeded();
    await page.screenshot({ path: captured + '/print-selected-390.png', animations: 'disabled' });
  }
  const event = page.waitForEvent('download');
  await download.click();
  const downloaded = await event;
  expect(downloaded.suggestedFilename()).toMatch(/학생용\.pdf$/);
  const pdf = await PDFDocument.load(await readFile(await downloaded.path()));
  const size = pdf.getPage(0).getSize();
  expect(size.width).toBeCloseTo((216 * 72) / 25.4, 2);
  expect(size.height).toBeCloseTo((279 * 72) / 25.4, 2);

  await page.reload();
  await expect(download).toBeEnabled({ timeout: 30000 });
  await page.getByText('저장한 양식', { exact: true }).click();
  await expect(page.getByRole('combobox', { name: '출력 양식', exact: true })).toHaveValue(
    layout.id,
  );
  await page.getByText('인쇄 설정', { exact: true }).click();
  await expect(paper.locator('option:checked')).toHaveText('216 × 279mm');
  await expect(paper).toBeDisabled();
  await page.getByRole('combobox', { name: '출력 양식', exact: true }).selectOption('');
  await expect(paper).toHaveValue('B4');
  await expect(paper).toBeEnabled();
});
