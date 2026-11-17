import { test, expect } from '@playwright/test';
import { createMockDraft } from '../lib/mock-exam/draft';
import { advanceToMockConfirm } from './helpers/mock-wizard';
import { mockTeacher, wizardPassage } from './helpers/mock-generation';

const editor = '지문 텍스트 직접 입력 또는 추출 결과 수정';

test('pending generation disables duplicates and logout rejects the late canonical response', async ({
  page,
}) => {
  const teacher = await mockTeacher(page);
  let release!: () => void;
  let mark!: () => void;
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  const requested = new Promise<void>((resolve) => {
    mark = resolve;
  });
  await page.route('**/api/generate', async (route) => {
    mark();
    await held;
    await route.fallback();
  });
  await page.goto('/mock/new');
  await page.getByLabel('시험지 이름').fill('PRIVATE_WIZARD_LATE');
  await page.getByLabel(editor).fill(wizardPassage);
  await advanceToMockConfirm(page);
  await page.getByRole('button', { name: '예시 문항 생성', exact: true }).click();
  await requested;
  await expect(page.getByRole('button', { name: /예시 문항 생성 중/ })).toBeDisabled();
  await expect(page.getByRole('button', { name: '이전 단계', exact: true })).toBeDisabled();
  await page.getByRole('button', { name: '로그아웃', exact: true }).click();
  release();
  await expect.poll(() => teacher.results.length).toBe(1);
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByText('PRIVATE_WIZARD_LATE')).toHaveCount(0);
  await page.getByRole('link', { name: '모의고사', exact: true }).click();
  await expect(page.getByLabel(editor)).toHaveValue('');
  await expect(page.getByRole('button', { name: '구성표로', exact: true })).toBeDisabled();
  expect(teacher.received).toHaveLength(1);
});

test('a late research response cannot overwrite another active passage or its former input', async ({
  page,
}) => {
  await mockTeacher(page);
  await page.route('**/api/session', (route) =>
    route.fulfill({ json: { signedIn: true, aiReady: true, email: 'teacher@example.test' } }),
  );
  let release!: () => void;
  let mark!: () => void;
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  const requested = new Promise<void>((resolve) => {
    mark = resolve;
  });
  await page.route('**/api/passages/draft', async (route) => {
    mark();
    await held;
    await route.fulfill({
      json: {
        title: 'LATE_RESEARCH_WIZARD',
        passage: wizardPassage + 'Late.',
        researchSummary: '합성 조사',
        sources: [{ title: '직접 쓴 출처', url: 'https://www.ebsi.co.kr/' }],
      },
    });
  });
  await page.goto('/mock/new');
  await page.getByLabel('시험지 이름').fill('원래 시험지 이름');
  await page.getByLabel(editor).fill(wizardPassage);
  await page.getByLabel('새 지문 주제', { exact: true }).fill('교실의 근거 비교');
  await page.getByRole('button', { name: '기출 조사해 새 지문 만들기', exact: true }).click();
  await requested;
  await page.getByRole('button', { name: '지문 추가', exact: true }).click();
  await page.getByLabel(editor).fill(wizardPassage + 'Second.');
  const response = page.waitForResponse('**/api/passages/draft');
  release();
  await response;
  await expect(page.getByLabel(editor)).toHaveValue(wizardPassage + 'Second.');
  await page.getByRole('button', { name: '지문 1 편집', exact: true }).click();
  await expect(page.getByLabel(editor)).toHaveValue(wizardPassage);
  await expect(page.getByLabel('시험지 이름')).toHaveValue('원래 시험지 이름');
});

test('generation errors retain configuration and a manual retry uses the real Mock handler', async ({
  page,
}) => {
  const teacher = await mockTeacher(page);
  let failed = false;
  await page.route('**/api/generate', async (route) => {
    if (!failed) {
      failed = true;
      await route.fulfill({
        status: 503,
        json: { error: '합성 연결 실패입니다. 다시 시도해 주세요.' },
      });
    } else await route.fallback();
  });
  await page.goto('/mock/new');
  await page.getByRole('button', { name: '예시 지문으로 체험', exact: true }).click();
  await advanceToMockConfirm(page);
  await page.getByLabel('출력 용지', { exact: true }).selectOption('B4');
  await page.getByRole('button', { name: '예시 문항 생성', exact: true }).click();
  await expect(page.getByText('합성 연결 실패입니다. 다시 시도해 주세요.')).toBeVisible();
  await expect(page).toHaveURL(/step=confirm/);
  await expect(page.getByLabel('출력 용지', { exact: true })).toHaveValue('B4');
  await page.getByRole('button', { name: '예시 문항 생성', exact: true }).click();
  await expect(page.getByLabel('시험지 제목')).toBeVisible();
  expect(teacher.received).toHaveLength(1);
});

test('legacy writing drafts restore text and require an explicit new blueprint selection', async ({
  page,
}) => {
  await page.addInitScript(
    (text) =>
      sessionStorage.setItem(
        'mogo_workspace_v1',
        JSON.stringify({
          version: 1,
          owner: null,
          form: {
            passage: text,
            title: '이전 작성 초안',
            types: ['topic'],
            difficulty: '보통',
            count: '5',
          },
          passageFile: '',
          webSources: [],
          exam: null,
          examDrafts: {},
        }),
      ),
    wizardPassage,
  );
  await page.goto('/mock/new');
  await expect(page.getByLabel(editor)).toHaveValue(wizardPassage);
  await expect(page.getByLabel('시험지 이름')).toHaveValue('이전 작성 초안');
  await page.getByRole('button', { name: '구성표로', exact: true }).click();
  await expect(page.getByText(/이전 5문항 작성 초안/)).toBeVisible();
  await expect(page.getByRole('button', { name: '확인으로', exact: true })).toBeDisabled();
  await page.getByRole('button', { name: '독해 전체 (지원 25/28)', exact: true }).click();
  await expect(page.getByRole('button', { name: '확인으로', exact: true })).toBeEnabled();
});

test('another account cannot restore private multi-passage configuration', async ({ page }) => {
  const mock = createMockDraft(wizardPassage);
  mock.passages[0].label = 'PRIVATE_ACCOUNT_A_WIZARD';
  await page.addInitScript(
    (draft) =>
      sessionStorage.setItem(
        'mogo_workspace_v1',
        JSON.stringify({
          version: 1,
          owner: 'a@example.test',
          form: {
            passage: draft.passages[0].text,
            title: 'PRIVATE_ACCOUNT_A_WIZARD',
            types: ['topic'],
            difficulty: '보통',
            count: '5',
            mock: draft,
          },
          passageFile: '',
          webSources: [],
          exam: null,
          examDrafts: {},
        }),
      ),
    mock,
  );
  await page.route('**/api/session', (route) =>
    route.fulfill({ json: { signedIn: true, aiReady: false, email: 'b@example.test' } }),
  );
  await page.route('**/api/exams', (route) => route.fulfill({ json: { exams: [] } }));
  await page.goto('/mock/new?step=confirm');
  await expect(page.getByLabel(editor)).toHaveValue('');
  await expect(page.getByLabel('시험지 이름')).toHaveValue('');
  await expect(page.getByText('PRIVATE_ACCOUNT_A_WIZARD')).toHaveCount(0);
});

test('explicit guest sign-in handoff resumes the confirmation and all passages', async ({
  page,
}) => {
  let signedIn = false;
  await page.route('**/api/session', (route) =>
    route.fulfill({
      json: { signedIn, aiReady: false, email: signedIn ? 'teacher@example.test' : null },
    }),
  );
  await page.route('**/api/exams', (route) => route.fulfill({ json: { exams: [] } }));
  await page.goto('/mock/new');
  await page.getByLabel(editor).fill(wizardPassage);
  await page.getByRole('button', { name: '지문 추가', exact: true }).click();
  await page.getByLabel(editor).fill(wizardPassage + 'Second.');
  await advanceToMockConfirm(page);
  await page.getByLabel('출력 용지', { exact: true }).selectOption('B4');
  await page.getByRole('button', { name: '로그인하고 생성', exact: true }).click();
  await expect(page).toHaveURL(/\/login$/);
  signedIn = true;
  await page.goto('/');
  await expect(page).toHaveURL(/\/mock\/new\?step=confirm$/);
  await expect(page.getByLabel('출력 용지', { exact: true })).toHaveValue('B4');
  await page.getByRole('button', { name: '이전 단계', exact: true }).click();
  await page.getByRole('button', { name: '이전 단계', exact: true }).click();
  await expect(page.getByRole('group', { name: '준비한 지문' }).getByRole('button')).toHaveCount(2);
  await expect(page.getByLabel(editor)).toHaveValue(wizardPassage + 'Second.');
});

for (const entry of ['header', 'upload', 'research']) {
  test(`guest ${entry} login preserves the current step and multiple passages`, async ({
    page,
  }) => {
    let signedIn = false;
    await page.route('**/api/session', (route) =>
      route.fulfill({
        json: { signedIn, aiReady: false, email: signedIn ? 'teacher@example.test' : null },
      }),
    );
    await page.route('**/api/exams', (route) => route.fulfill({ json: { exams: [] } }));
    await page.goto('/mock/new');
    await page.getByLabel(editor).fill(wizardPassage);
    await page.getByRole('button', { name: '지문 추가', exact: true }).click();
    await page.getByLabel(editor).fill(wizardPassage + 'Second.');
    const region = page.locator(entry === 'header' ? 'header' : `.passage-${entry}`);
    await region.getByRole('link', { name: '로그인', exact: true }).click();
    await expect(page).toHaveURL(/\/login$/);
    signedIn = true;
    await page.goto('/');
    await expect(page).toHaveURL(/\/mock\/new\?step=passages$/);
    await expect(page.getByRole('group', { name: '준비한 지문' }).getByRole('button')).toHaveCount(
      2,
    );
    await expect(page.getByLabel(editor)).toHaveValue(wizardPassage + 'Second.');
  });
}
