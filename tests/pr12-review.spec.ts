import { test, expect } from '@playwright/test';
import { examV2Schema } from '../lib/domain/exam-v2';
import { examFixture } from './fixtures/exam-v2';
import { questionFixture } from './fixtures/question-v2';
import { mockTeacher } from './helpers/mock-generation';

for (const shared of [false, true]) {
  test(`canonical underline and repeated evidence position survive ${shared ? 'shared' : 'individual'} reading`, async ({
    page,
  }, testInfo) => {
    const segments = [
      { text: 'A quiet plan. ' },
      { text: 'A quiet', style: 'underline' as const },
      { text: ' plan.' },
    ];
    const q = {
      ...questionFixture('implied_meaning'),
      segments: shared ? undefined : segments,
      evidence: [{ quote: 'A quiet', start: 14, end: 21 }],
    };
    const exam = examV2Schema.parse({
      ...examFixture(),
      questions: [q],
      passages: [{ id: 'p1', segments }],
    });
    await mockTeacher(page);
    await page.route('**/api/exams', (route) => route.fulfill({ json: { exams: [exam] } }));
    await page.goto(`/exams/${exam.id}`);
    const reading = page.getByRole('region', { name: '문항 본문', exact: true });
    await expect(reading.locator('u')).toHaveText('A quiet');
    await expect(reading.locator('u mark')).toHaveText('A quiet');
    expect(
      await reading.locator('u').evaluate((el) => getComputedStyle(el).textDecorationLine),
    ).toContain('underline');
    await expect(
      reading.getByText('근거를 지문에서 찾지 못했습니다.', { exact: false }),
    ).toHaveCount(0);
    await expect(page.getByRole('button', { name: /PDF 미리보기/ })).toBeDisabled();
    if (shared) {
      await page.setViewportSize({ width: 390, height: 844 });
      await reading.getByRole('heading', { level: 2 }).click();
      await page.screenshot({ path: testInfo.outputPath('canonical-underline-shared.png') });
    }
  });
}

test('source evidence crosses circled marks without losing underline or falsely reporting missing evidence', async ({
  page,
}) => {
  const q = questionFixture('grammar');
  const exam = examV2Schema.parse({
    ...examFixture(),
    questions: [{ ...q, evidence: [{ quote: 'sharelearnhelpgrowcare', start: 0, end: 22 }] }],
  });
  await mockTeacher(page);
  await page.route('**/api/exams', (route) => route.fulfill({ json: { exams: [exam] } }));
  await page.goto(`/exams/${exam.id}`);
  const reading = page.getByRole('region', { name: '문항 본문', exact: true });
  await expect(reading.locator('u')).toHaveCount(5);
  expect((await reading.locator('mark').allTextContents()).join('')).toBe('sharelearnhelpgrowcare');
  await expect(reading.locator('.review-evidence-missing')).toHaveCount(0);
  await expect(reading.locator('.question-passage')).toContainText('①');
});

test('exam-only failed verification is visible and excluded from safe bulk review', async ({
  page,
}) => {
  const exam = examV2Schema.parse({
    ...examFixture(2),
    verification: [
      {
        questionId: 'q1',
        index: 0,
        verdict: 'fail',
        votes: [],
        agreed: false,
        reasons: ['합성 독립 풀이 불일치'],
      },
    ],
  });
  await mockTeacher(page);
  await page.route('**/api/exams', (route) => route.fulfill({ json: { exams: [exam] } }));
  await page.goto(`/exams/${exam.id}`);
  await expect(page.getByText('검증 확인 필요 1건', { exact: true })).toBeVisible();
  await expect(page.getByText('합성 독립 풀이 불일치', { exact: true })).toBeVisible();
  await page.getByLabel('검토 상태', { exact: true }).selectOption('verification');
  await page.locator('.review-bulk > summary').click();
  await expect(
    page.getByRole('button', { name: '안전한 문항 일괄 검토', exact: true }),
  ).toBeDisabled();
});

test('single and bulk regeneration disclose all edited siblings before making the Mock request', async ({
  page,
}) => {
  const exam = examV2Schema.parse({
    ...examFixture(),
    questions: ['long_order', 'reference', 'long_content_mismatch'].map((type, i) => ({
      ...questionFixture(type as 'long_order'),
      number: 43 + i,
    })),
    groups: [
      {
        id: 'group-43',
        passageId: 'p1',
        questionIds: ['long_order-0', 'reference-0', 'long_content_mismatch-0'],
        instruction: '직접 쓴 장문 묶음',
      },
    ],
  });
  const teacher = await mockTeacher(page);
  await page.route('**/api/exams', (route) => route.fulfill({ json: { exams: [exam] } }));
  await page.goto(`/exams/${exam.id}`);
  await page.getByLabel('문항 이동', { exact: true }).selectOption('reference-0');
  await page.getByRole('button', { name: '문항 수정', exact: true }).click();
  await page.getByLabel('문제', { exact: true }).fill('교사가 고친 형제 문항');
  await page.getByLabel('문항 이동', { exact: true }).selectOption('long_order-0');
  await page.locator('#review-reading-heading').click();
  await page.keyboard.press('r');
  const dialog = page.getByRole('alertdialog');
  await expect(dialog).toContainText('3문항');
  await expect(dialog).toContainText('43, 44, 45');
  expect(teacher.received).toHaveLength(0);
  await dialog.getByRole('button', { name: '취소', exact: true }).click();
  await page.getByRole('checkbox', { name: '현재 문항 선택', exact: true }).check();
  await page.locator('.review-bulk > summary').click();
  await page.getByRole('button', { name: '선택 다시 만들기', exact: true }).click();
  await expect(dialog).toContainText('3문항');
  await expect(dialog).toContainText('43, 44, 45');
  expect(teacher.received).toHaveLength(0);
  await dialog.getByRole('button', { name: '예시 문항으로 다시 만들기', exact: true }).click();
  await expect.poll(() => teacher.received.length).toBe(1);
  expect(teacher.received[0].slots.map((slot) => slot.number)).toEqual([43, 44, 45]);
});

test('held login navigation cannot let delayed autosave or pagehide erase the staged guest handoff', async ({
  page,
}) => {
  await page.clock.install();
  let signedIn = false;
  await page.route('**/api/session', (route) =>
    route.fulfill({
      json: { signedIn, aiReady: false, email: signedIn ? 'teacher@example.test' : null },
    }),
  );
  await page.route('**/api/exams', (route) => route.fulfill({ json: { exams: [] } }));
  await page.route('**/api/references', (route) => route.fulfill({ json: { documents: [] } }));
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  let started = false;
  await page.route(
    (url) => url.pathname === '/login',
    async (route) => {
      started = true;
      await gate;
      await route.continue().catch(() => {});
    },
  );
  try {
    await page.goto('/mock/new');
    await page.getByRole('button', { name: '예시 시험지 열기', exact: true }).click();
    await page.getByLabel('시험지 제목').fill('로그인 전달 합성 시험지');
    const reviewUrl = page.url();

    await page.getByRole('button', { name: '내 시험지에 저장', exact: true }).click();
    await expect.poll(() => started).toBe(true);
    await page.clock.fastForward(3000);
    await page.evaluate(() => window.dispatchEvent(new Event('pagehide')));
    const staged = await page.evaluate(() => ({
      workspace: sessionStorage.getItem('mogo_workspace_v1'),
      exam: !!sessionStorage.getItem('mogo_draft'),
      form: !!sessionStorage.getItem('mogo_form'),
    }));
    expect(staged).toEqual({ workspace: null, exam: true, form: true });
    release();
    await expect(page).toHaveURL(/\/login$/);
    signedIn = true;
    await page.goto(reviewUrl);
    await expect(page.getByLabel('시험지 제목')).toHaveValue('로그인 전달 합성 시험지');
  } finally {
    release();
  }
});
