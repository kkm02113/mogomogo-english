import { reviewSample } from './helpers/review';
import { advanceToMockConfirm } from './helpers/mock-wizard';
import { test, expect } from '@playwright/test';
import { assertVisualRules } from './helpers/workspace-visual';
import { createSampleExam, samplePassage } from '../lib/sample';

const routes = [
  ['/', '어떤 시험지를 만들까요?'],
  ['/mock/new', '모의고사 만들기'],
  ['/school', '내신 대비'],
  ['/exams', /^내 시험지 \d+$/],
  ['/references', '교사 자료함'],
  ['/more', '더보기'],
  ['/settings', '설정'],
  ['/guide', '지문 한 편에서, 시험지 한 장까지.'],
] as const;

for (const width of [390, 1366]) {
  const height = width === 390 ? 844 : 768;
  for (const [url, heading] of routes) {
    test(`${url} meets primary, touch, text, overflow and reload rules at ${width}px`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height });
      await page.goto(url);
      await expect(page.getByRole('heading', { name: heading, exact: true })).toBeVisible();
      await assertVisualRules(page, page.locator('main.workspace'), width, height);
      if (url === '/') {
        const sizes = await page.locator('.mode-start').evaluateAll((items) =>
          items.map((item) => ({
            width: item.getBoundingClientRect().width,
            height: item.getBoundingClientRect().height,
          })),
        );
        expect(Math.abs(sizes[0].width - sizes[1].width)).toBeLessThanOrEqual(1);
        expect(Math.abs(sizes[0].height - sizes[1].height)).toBeLessThanOrEqual(1);
      }
      await page.reload();
      await expect(page.getByRole('heading', { name: heading, exact: true })).toBeVisible();
      await expect(page).toHaveURL(new RegExp(url === '/' ? '/$' : url + '$'));
    });
  }
  test(`signed-in library keeps one primary action as the input method changes at ${width}px`, async ({
    page,
  }) => {
    await page.route('**/api/session', (route) =>
      route.fulfill({ json: { signedIn: true, aiReady: false, email: 'teacher@example.test' } }),
    );
    await page.route('**/api/exams', (route) => route.fulfill({ json: { exams: [] } }));
    await page.route('**/api/references', (route) => route.fulfill({ json: { documents: [] } }));
    await page.setViewportSize({ width, height });
    await page.goto('/references');
    await expect(page.getByRole('heading', { name: '자료 등록', exact: true })).toBeVisible();
    await assertVisualRules(page, page.locator('main.workspace'), width, height);
    await page.getByLabel('자료 텍스트').fill('A teacher prepares original classroom material.');
    await assertVisualRules(page, page.locator('main.workspace'), width, height);
  });
  test(`login keeps accessible controls and a reachable primary at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height });
    await page.goto('/login');
    await assertVisualRules(page, page.locator('.login-page'), width, height);
  });
  test(`source links remain touchable after research and in generated review at ${width}px`, async ({
    page,
  }) => {
    const sources = [{ title: '직접 만든 자료 설명', url: 'https://www.ebsi.co.kr/' }];
    const exam = {
      ...createSampleExam(),
      sample: false,
      generation: {
        model: 'mock/local',
        generatedAt: new Date().toISOString(),
        references: [],
        webSources: sources,
      },
    };
    await page.route('**/api/session', (route) =>
      route.fulfill({ json: { signedIn: true, aiReady: true, email: 'teacher@example.test' } }),
    );
    await page.route('**/api/exams', (route) => route.fulfill({ json: { exams: [] } }));
    await page.route('**/api/passages/draft', (route) =>
      route.fulfill({
        json: {
          title: '직접 만든 지문',
          passage: samplePassage,
          researchSummary: '모의 조사 결과입니다.',
          sources,
        },
      }),
    );
    await page.route('**/api/generate', (route) => route.fulfill({ json: { exam } }));
    await page.setViewportSize({ width, height });
    await page.goto('/mock/new');
    await page.getByLabel('새 지문 주제', { exact: true }).fill('교실에서 근거 비교');
    await page.getByRole('button', { name: '기출 조사해 새 지문 만들기', exact: true }).click();
    await expect(page.locator('.passage-research-result a')).toHaveCount(1);
    await assertVisualRules(page, page.locator('main.workspace'), width, height);
    await advanceToMockConfirm(page);
    await page.getByRole('button', { name: /예시 문항 생성/ }).click();
    await expect(page.locator('.generation-meta a')).toHaveCount(1);
    await assertVisualRules(page, page.locator('main.workspace'), width, height);
  });
  test(`delete confirmation keeps both actions visible and contained at ${width}px`, async ({
    page,
  }) => {
    const exam = createSampleExam();
    await page.route('**/api/session', (route) =>
      route.fulfill({ json: { signedIn: true, aiReady: false, email: 'teacher@example.test' } }),
    );
    await page.route('**/api/exams', (route) => route.fulfill({ json: { exams: [exam] } }));
    await page.setViewportSize({ width, height });
    await page.goto('/exams');
    await page.getByRole('button', { name: exam.title + ' 삭제', exact: true }).click();
    await assertVisualRules(page, page.getByRole('alertdialog'), width, height);
    const cancel = await page.getByRole('button', { name: '취소', exact: true }).boundingBox();
    const remove = await page.getByRole('button', { name: '삭제', exact: true }).boundingBox();
    expect(cancel).not.toBeNull();
    expect(remove).not.toBeNull();
    if (width < 1024) expect(cancel!.y + cancel!.height).toBeLessThanOrEqual(remove!.y);
    await page.getByRole('button', { name: '취소', exact: true }).click();
    await expect(page.getByRole('alertdialog')).toHaveCount(0);
    await expect(page.getByRole('heading', { name: exam.title, exact: true })).toBeVisible();
  });
  test(`review and actual PDF dialog preserve the export gate and touch rules at ${width}px`, async ({
    page,
  }) => {
    test.setTimeout(90000);
    await page.setViewportSize({ width, height });
    await page.goto('/mock/new');
    await page.getByRole('button', { name: '예시 시험지 열기', exact: true }).click();
    await expect(page.getByLabel('시험지 제목')).toBeVisible();
    await expect(page.locator('main.workspace [data-primary]')).toBeDisabled();
    await assertVisualRules(page, page.locator('main.workspace'), width, height);
    await reviewSample(page);
    await page.getByRole('button', { name: /PDF 미리보기/ }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog.getByRole('button', { name: 'PDF 다운로드' })).toBeEnabled({
      timeout: 30000,
    });
    await assertVisualRules(page, dialog, width, height);
    await expect
      .poll(() => page.getByLabel('시험지 제목').evaluate((el) => getComputedStyle(el).fontSize))
      .toBe(width < 1024 ? '22px' : '24px');
    await page.getByRole('button', { name: '미리보기 닫기' }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
  });
}
