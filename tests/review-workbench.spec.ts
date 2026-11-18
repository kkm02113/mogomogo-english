import { failLogout } from './helpers/failed-logout';
import { test, expect, type Page } from '@playwright/test';
import { createSampleExam } from '../lib/sample';
import { mockTeacher } from './helpers/mock-generation';
import { assertVisualRules } from './helpers/workspace-visual';

async function openReview(page: Page, warning = false) {
  await mockTeacher(page);
  const exam = createSampleExam();
  if (warning)
    exam.qualityWarnings = [
      {
        id: 'synthetic-review-warning',
        questionId: exam.questions[0].id,
        reason: '합성 확인 경고',
        evidence: '직접 쓴 검사 안내',
        acknowledgedAt: null,
      },
    ];
  await page.route('**/api/exams', (route) => route.fulfill({ json: { exams: [exam] } }));
  await page.goto(`/exams/${exam.id}`);
  await expect(page.getByLabel('시험지 제목')).toHaveValue(exam.title);
  return exam;
}

for (const width of [390, 1366]) {
  test(`responsive review shows one question and usable reading/edit panes at ${width}px`, async ({
    page,
  }) => {
    const height = width === 390 ? 844 : 768;
    await page.setViewportSize({ width, height });
    const exam = await openReview(page);
    await expect(page.locator('[data-review-current]')).toHaveAttribute(
      'data-review-current',
      exam.questions[0].id,
    );
    await expect(page.locator('.question-card')).toHaveCount(1);
    const reading = page.getByRole('region', { name: '문항 본문', exact: true });
    await expect(reading).toBeVisible();
    if (width >= 1024) {
      const editing = page.getByRole('region', { name: '문항 편집', exact: true });
      await expect(editing).toBeVisible();
      const a = (await reading.boundingBox())!,
        b = (await editing.boundingBox())!;
      expect(a.x + a.width).toBeLessThanOrEqual(b.x + 1);
      expect(Math.abs(a.y - b.y)).toBeLessThan(50);
    }
    await assertVisualRules(page, page.locator('main.workspace'), width, height);
    await page.getByRole('button', { name: '문항 수정', exact: true }).click();
    await expect(page.getByLabel('문제', { exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: '정답 2번', exact: true })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
  });
}

test('review completion stays on the current filtered item until warning confirmation and explicit movement', async ({
  page,
}) => {
  const exam = await openReview(page, true);
  await page.getByLabel('검토 상태', { exact: true }).selectOption('unreviewed');
  await page.locator('[data-primary]').click();
  await expect(page.locator('[data-review-current]')).toHaveAttribute(
    'data-review-current',
    exam.questions[0].id,
  );
  await expect(
    page.getByRole('button', { name: '문항 검토 후 경고 확인', exact: true }),
  ).toBeEnabled();
  await expect(page.locator('[data-primary]')).toBeDisabled();
  await page.getByRole('button', { name: '문항 검토 후 경고 확인', exact: true }).click();
  await expect(page.locator('[data-primary]')).toHaveText(/다음 문항/);
  await page.locator('[data-primary]').click();
  await expect(page.locator('[data-review-current]')).toHaveAttribute(
    'data-review-current',
    exam.questions[1].id,
  );
  await expect(page.getByRole('button', { name: /PDF 미리보기/ })).toBeDisabled();
});

test('keyboard navigation ignores edits, repeat and dialogs; reload restores active question, filters and modified content', async ({
  page,
}) => {
  const exam = await openReview(page, true);
  await page.getByRole('heading', { name: exam.questions[0].prompt, exact: true }).click();
  await page.keyboard.press('j');
  await expect(page.locator('[data-review-current]')).toHaveAttribute(
    'data-review-current',
    exam.questions[1].id,
  );
  await page.keyboard.press('k');
  await page.keyboard.press('Space');
  await expect(page.getByRole('checkbox', { name: '문제·정답·해설을 확인했어요' })).toBeChecked();
  await page.keyboard.press('e');
  const prompt = page.getByLabel('문제', { exact: true });
  await expect(prompt).toBeFocused();
  await prompt.fill('Teacher revised this original question.');
  await page.keyboard.press('j');
  await expect(page.locator('[data-review-current]')).toHaveAttribute(
    'data-review-current',
    exam.questions[0].id,
  );
  await expect(
    page.getByRole('checkbox', { name: '문제·정답·해설을 확인했어요' }),
  ).not.toBeChecked();
  const acknowledgments = page.getByRole('button', { name: '문항 검토 후 경고 확인', exact: true });
  await expect(acknowledgments).toHaveCount(2);
  for (const button of await acknowledgments.all()) await expect(button).toBeDisabled();
  await page.getByLabel('검토 상태', { exact: true }).selectOption('modified');
  await expect(page.getByLabel('문항 이동', { exact: true })).toHaveValue(exam.questions[0].id);
  await page.reload();
  await expect(page.getByLabel('검토 상태', { exact: true })).toHaveValue('modified');
  await expect(prompt).toHaveValue('Teacher revised this original question.j');
  await expect(page.getByRole('button', { name: /PDF 미리보기/ })).toBeDisabled();
  await page
    .getByRole('heading', { name: 'Teacher revised this original question.j', exact: true })
    .click();
  await page.keyboard.press('r');
  await expect(page.getByRole('alertdialog')).toHaveCount(0);
  await expect(page.getByText(/합성 예시 문항을 확인하고/)).toBeVisible();
});

test('bulk actions require confirmation, preserve selection outside filters, and deletion cannot remove the last item', async ({
  page,
}) => {
  const exam = await openReview(page);
  await page.getByText('일괄 작업 · 선택 0문항', { exact: true }).click();
  await page.getByRole('button', { name: '전체 검토 완료', exact: true }).click();
  const dialog = page.getByRole('alertdialog');
  await expect(dialog).toBeVisible();
  await page.keyboard.press('j');
  await expect(page.locator('[data-review-current]')).toHaveAttribute(
    'data-review-current',
    exam.questions[0].id,
  );
  await dialog.getByRole('button', { name: '취소', exact: true }).click();
  await expect(
    page.getByRole('checkbox', { name: '문제·정답·해설을 확인했어요' }),
  ).not.toBeChecked();
  await page.getByRole('button', { name: '조건에 맞는 문항 선택·해제', exact: true }).click();
  await page.getByLabel('문항 유형', { exact: true }).selectOption('grammar');
  await page.getByRole('button', { name: '선택 삭제', exact: true }).click();
  await expect(dialog).toContainText(/필터 밖/);
  await dialog.getByRole('button', { name: '선택 문항 삭제', exact: true }).click();
  await expect(page.getByText(/문항이 하나 이상/)).toBeVisible();
  await expect(page.getByLabel('문항 이동', { exact: true })).toHaveValue(exam.questions[1].id);
});

test('Mock regeneration retains originals on failure and discards a response after leaving the exam', async ({
  page,
}) => {
  const exam = await openReview(page);
  await page.route('**/api/generate', (route) =>
    route.fulfill({ status: 503, json: { error: '합성 재시도 검사' } }),
  );
  const regenerate = page.getByRole('button', { name: '예시 문항 다시 만들기', exact: true });
  await regenerate.click();
  await expect(page.getByText('합성 재시도 검사', { exact: true })).toBeVisible();
  await expect(
    page.getByRole('heading', { name: exam.questions[0].prompt, exact: true }),
  ).toBeVisible();
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  let started = false;
  await page.route('**/api/generate', async (route) => {
    started = true;
    await gate;
    await route.fulfill({ json: { exam, partial: false } });
  });
  await regenerate.click();
  await expect.poll(() => started).toBe(true);
  await page.getByRole('link', { name: '홈', exact: true }).click();
  release();
  await expect(page.getByLabel('시험지 제목')).toHaveCount(0);
  await expect(page.getByText(/합성 예시 문항을 확인하고/)).toHaveCount(0);
});

test('storage failure is visible and repeated/composing navigation does not move a question', async ({
  page,
}) => {
  await page.addInitScript(() => {
    Storage.prototype.setItem = () => {
      throw new Error('synthetic quota');
    };
  });
  const exam = await openReview(page);
  await expect(page.getByText(/브라우저 초안 저장 불가/)).toBeVisible();
  await page.locator('#review-reading-heading').focus();
  await page
    .locator('#review-reading-heading')
    .dispatchEvent('keydown', { key: 'j', repeat: true });
  await page
    .locator('#review-reading-heading')
    .dispatchEvent('keydown', { key: 'j', isComposing: true });
  await expect(page.locator('[data-review-current]')).toHaveAttribute(
    'data-review-current',
    exam.questions[0].id,
  );
});

test('partial regeneration never replaces original questions and allows explicit retry', async ({
  page,
}) => {
  const exam = await openReview(page);
  await page.route('**/api/generate', (route) =>
    route.fulfill({ json: { exam: { ...exam, questions: [exam.questions[0]] }, partial: true } }),
  );
  await page.getByRole('button', { name: '예시 문항 다시 만들기', exact: true }).click();
  await expect(page.getByText(/모두 생성되지 않아 원래 문항/)).toBeVisible();
  await expect(page.getByLabel('문항 이동', { exact: true }).locator('option')).toHaveCount(
    exam.questions.length,
  );
  await expect(
    page.getByRole('button', { name: '예시 문항 다시 만들기', exact: true }),
  ).toBeEnabled();
});

test('when every question is reviewed the main action opens output instead of cycling questions', async ({
  page,
}) => {
  await openReview(page);
  await page.locator('.review-bulk > summary').click();
  await page.getByRole('button', { name: '전체 검토 완료', exact: true }).click();
  await page
    .getByRole('alertdialog')
    .getByRole('button', { name: '검토 완료로 표시', exact: true })
    .click();
  await expect(page.locator('main.workspace [data-primary]')).toHaveText('시험지 출력하기');
});

test('failed logout releases regeneration controls and rejects its older response', async ({
  page,
}) => {
  const exam = await openReview(page);
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  let started = false;
  await page.route('**/api/generate', async (route) => {
    started = true;
    await gate;
    await route.fulfill({ json: { exam } });
  });
  const button = page.getByRole('button', { name: '예시 문항 다시 만들기', exact: true });
  await button.click();
  await expect.poll(() => started).toBe(true);
  await failLogout(page);
  await expect(button).toBeEnabled();
  release();
  await expect(page.getByText(/합성 예시 문항을 확인하고/)).toHaveCount(0);
  await expect(
    page.getByRole('heading', { name: exam.questions[0].prompt, exact: true }),
  ).toBeVisible();
});

test('shared annotated passages use the canonical adapter read-only protection', async ({
  page,
}) => {
  const { examFixture } = await import('./fixtures/exam-v2');
  const { questionFixture } = await import('./fixtures/question-v2');
  const { examV2Schema } = await import('../lib/domain/exam-v2');
  const question = questionFixture('implied_meaning');
  const exam = examV2Schema.parse({
    ...examFixture(),
    questions: [{ ...question, segments: undefined }],
    passages: [{ id: 'p1', segments: question.segments }],
  });
  await mockTeacher(page);
  await page.route('**/api/exams', (route) => route.fulfill({ json: { exams: [exam] } }));
  await page.goto(`/exams/${exam.id}`);
  await page.getByRole('button', { name: '문항 수정', exact: true }).click();
  await expect(page.getByLabel('지문', { exact: true })).toHaveJSProperty('readOnly', true);
  await expect(page.getByText(/구조화된 지문은 읽기 전용/)).toBeVisible();
  await page.getByLabel('문제', { exact: true }).fill('교사가 고친 합성 발문');
  await expect(page.getByRole('checkbox', { name: '문제·정답·해설을 확인했어요' })).toBeEnabled();
});

test('a server-saved edited answer stays outside safe bulk review after browser preferences are cleared', async ({
  page,
}) => {
  const { toExamV2 } = await import('../lib/exam');
  let stored = toExamV2(createSampleExam());
  stored.questions[0].verification = { verdict: 'pass', agreed: true, votes: [], reasons: [] };
  await mockTeacher(page);
  let writes = 0;
  await page.route('**/api/exams', (route) => {
    if (route.request().method() === 'POST') {
      stored = route.request().postDataJSON().exam;
      writes++;
      return route.fulfill({ json: { saved: true } });
    }
    return route.fulfill({ json: { exams: [stored] } });
  });
  await page.goto(`/exams/${stored.id}`);
  await page.getByRole('button', { name: '정답 4번', exact: true }).click();
  await page.getByRole('button', { name: '내 시험지에 저장', exact: true }).click();
  await expect.poll(() => writes).toBe(1);
  await page.addInitScript(() => sessionStorage.clear());
  await page.reload();
  await expect(page.getByText(/검증 결과: 수정 후 사람 확인 필요/)).toBeVisible();
  await expect(page.getByText('검증 확인 필요 1건', { exact: true })).toBeVisible();
  await page.getByLabel('검토 상태', { exact: true }).selectOption('verification');
  await page.locator('.review-bulk > summary').click();
  await expect(page.getByRole('button', { name: '전체 검토 완료', exact: true })).toBeDisabled();
  await page.getByRole('checkbox', { name: '문제·정답·해설을 확인했어요' }).check();
  await expect(
    page.getByRole('button', { name: '문항 검토 후 경고 확인', exact: true }),
  ).toBeEnabled();
});
