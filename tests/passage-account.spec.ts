import { test, expect, type Page } from '@playwright/test';

test.use({
  launchOptions: { executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' },
});

const editorName = '지문 텍스트 직접 입력 또는 추출 결과 수정';
const documentId = '11111111-1111-4111-8111-111111111111';
const extractionUrl = `**/api/references/${documentId}/extract`;
const privatePassage =
  'PRIVATE_UPLOAD_7341 ' +
  'Students compare evidence carefully before explaining their choices. '.repeat(12);
const draft = {
  title: 'PRIVATE_DRAFT_TITLE_7341',
  passage: 'PRIVATE_DRAFT_PASSAGE_7341 ' + privatePassage,
  researchSummary: 'PRIVATE_RESEARCH_SUMMARY_7341',
  sources: [{ title: 'PRIVATE_SOURCE_TITLE_7341', url: 'https://www.ebsi.co.kr/' }],
};
const extracted = { paragraphs: [{ ordinal: 0, page: null, text: privatePassage }], warnings: [] };

test.beforeEach(async ({ page }) => {
  await page.route('**/api/session', (route) =>
    route.fulfill({ json: { aiReady: true, signedIn: true, email: 'teacher@example.com' } }),
  );
  await page.route('**/api/exams', (route) => route.fulfill({ json: { exams: [] } }));
  await page.route('**/api/references/upload-url', (route) =>
    route.fulfill({
      json: { id: documentId, path: 'teacher/private.txt', token: 'synthetic-upload-token' },
    }),
  );
  await page.route('**/storage/v1/object/upload/sign/**', (route) =>
    route.fulfill({ json: { Key: 'teacher/private.txt' } }),
  );
  await page.route(`**/api/references?id=${documentId}`, (route) =>
    route.fulfill({ json: { deleted: true } }),
  );
  await page.goto('http://127.0.0.1:3001');
  await expect(page.getByRole('button', { name: '로그아웃', exact: true })).toBeVisible();
});

async function upload(page: Page) {
  await page.getByLabel('지문 또는 시험 파일 선택').setInputFiles({
    name: 'PRIVATE_FILE_7341.txt',
    mimeType: 'text/plain',
    buffer: Buffer.from(privatePassage),
  });
  await page.getByText('자료의 보관과 AI 전송 권한이 있으며 학생 개인정보를 제거했습니다.').click();
  await page.getByRole('button', { name: '파일에서 지문 추출', exact: true }).click();
}

async function startDraft(page: Page) {
  await page.getByLabel(editorName).fill(privatePassage);
  await page.getByLabel('새 지문 주제', { exact: true }).fill('PRIVATE_TOPIC_7341');
  await page.getByRole('button', { name: '기출 조사해 새 지문 만들기', exact: true }).click();
}

async function logout(page: Page) {
  await page.getByRole('button', { name: '로그아웃', exact: true }).click();
  await expect(page.locator('a.account-button')).toBeVisible();
}

async function failLogout(page: Page) {
  const session = {
    access_token: 'synthetic-access-token',
    refresh_token: 'synthetic-refresh-token',
    expires_in: 3600,
    expires_at: Math.floor(Date.now() / 1000) + 3600,
    token_type: 'bearer',
    user: {
      id: documentId,
      aud: 'authenticated',
      role: 'authenticated',
      email: 'teacher@example.test',
    },
  };
  await page.context().addCookies([
    {
      name: 'sb-127-auth-token',
      value: 'base64-' + Buffer.from(JSON.stringify(session)).toString('base64url'),
      domain: '127.0.0.1',
      path: '/',
    },
  ]);
  await page.route('**/auth/v1/logout**', (route) =>
    route.fulfill({ status: 500, json: { message: 'Synthetic logout failure' } }),
  );
  await page.getByRole('button', { name: '로그아웃', exact: true }).click();
  await expect(page.getByText('로그아웃하지 못했습니다. 다시 시도해 주세요.')).toBeVisible();
  await expect(page.getByRole('button', { name: '로그아웃', exact: true })).toBeVisible();
}

async function holdResponse(page: Page, url: string, json: unknown) {
  let release!: () => Promise<void>;
  let notifyRequested!: () => void;
  const requested = new Promise<void>((resolve) => {
    notifyRequested = resolve;
  });
  await page.route(
    url,
    (route) =>
      new Promise<void>((resolve) => {
        release = async () => {
          await route.fulfill({ json });
          resolve();
        };
        notifyRequested();
      }),
  );
  return {
    requested,
    async finish() {
      await release();
      // Allow React to commit any state restored by the response before asserting absence.
      await page.evaluate(
        () =>
          new Promise<void>((resolve) => {
            requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
          }),
      );
    },
  };
}

async function expectNoPrivatePassage(page: Page) {
  await expect(page.getByLabel(editorName)).toHaveValue('');
  await expect(page.getByLabel('시험지 이름')).toHaveValue('');
  await expect(page.getByText(/PRIVATE_(?:UPLOAD|FILE|DRAFT|RESEARCH|SOURCE)/)).toHaveCount(0);
  await expect(page.getByRole('button', { name: '선택한 문단을 지문으로 사용' })).toHaveCount(0);
}

test('logout clears completed extraction, selected file and approval controls', async ({
  page,
}) => {
  await page.route(extractionUrl, (route) => route.fulfill({ json: extracted }));
  await upload(page);
  await expect(page.getByRole('button', { name: '선택한 문단을 지문으로 사용' })).toBeVisible();
  await logout(page);
  await expectNoPrivatePassage(page);
  await expect(page.getByLabel('지문 또는 시험 파일 선택')).toHaveValue('');
  await expect(
    page.getByRole('checkbox', {
      name: '자료의 보관과 AI 전송 권한이 있으며 학생 개인정보를 제거했습니다.',
    }),
  ).not.toBeChecked();
});

test('an extraction response arriving after logout cannot restore the chooser', async ({
  page,
}) => {
  const held = await holdResponse(page, extractionUrl, extracted);
  await upload(page);
  await held.requested;
  await logout(page);
  await held.finish();
  await expectNoPrivatePassage(page);
});

test('a passage draft arriving after logout cannot restore passage or title', async ({ page }) => {
  const held = await holdResponse(page, '**/api/passages/draft', draft);
  await startDraft(page);
  await held.requested;
  await logout(page);
  await held.finish();
  await expectNoPrivatePassage(page);
});

test('an unmounted passage draft cannot update the parent after logout', async ({ page }) => {
  const held = await holdResponse(page, '**/api/passages/draft', draft);
  await startDraft(page);
  await held.requested;
  await page.getByRole('button', { name: '내 시험지' }).click();
  await expect(page.getByRole('heading', { name: /내 시험지/ })).toBeVisible();
  await logout(page);
  await held.finish();
  await expectNoPrivatePassage(page);
});

test('logout clears a completed passage research result and topic', async ({ page }) => {
  await page.route('**/api/passages/draft', (route) => route.fulfill({ json: draft }));
  await startDraft(page);
  await expect(page.getByLabel(editorName)).toHaveValue(draft.passage);
  await logout(page);
  await expectNoPrivatePassage(page);
  await expect(page.getByLabel('새 지문 주제', { exact: true })).toHaveValue('');
});

test('failed logout allows a fresh draft while rejecting the old pending result', async ({
  page,
}) => {
  const held = await holdResponse(page, '**/api/passages/draft', draft);
  await startDraft(page);
  await held.requested;
  await failLogout(page);
  await held.finish();
  await expect(page.getByLabel(editorName)).toHaveValue(privatePassage);
  await page.getByLabel('새 지문 주제', { exact: true }).fill('retry topic');
  await expect(
    page.getByRole('button', { name: '기출 조사해 새 지문 만들기', exact: true }),
  ).toBeEnabled();
  const retryDraft = { ...draft, title: 'Retry title', passage: 'Retry passage ' + privatePassage };
  await page.route('**/api/passages/draft', (route) => route.fulfill({ json: retryDraft }));
  await page.getByRole('button', { name: '기출 조사해 새 지문 만들기', exact: true }).click();
  await expect(page.getByLabel(editorName)).toHaveValue(retryDraft.passage);
});

test('failed logout resets stale extraction and allows a fresh upload to apply', async ({
  page,
}) => {
  await page.route(extractionUrl, (route) => route.fulfill({ json: extracted }));
  await upload(page);
  await expect(page.getByRole('button', { name: '선택한 문단을 지문으로 사용' })).toBeVisible();
  await failLogout(page);
  await expect(page.getByRole('button', { name: '선택한 문단을 지문으로 사용' })).toHaveCount(0);
  await upload(page);
  await page.getByRole('button', { name: '선택한 문단을 지문으로 사용' }).click();
  await expect(page.getByLabel(editorName)).toHaveValue(privatePassage.trim());
});
