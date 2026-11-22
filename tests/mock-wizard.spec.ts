import { test, expect } from '@playwright/test';
import { advanceToMockConfirm } from './helpers/mock-wizard';
import { mockTeacher, wizardPassage } from './helpers/mock-generation';

for (const width of [390, 1366]) {
  test(`writing moves to a real blueprint step at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await page.goto('/mock/new');
    await page.getByRole('button', { name: '예시 지문으로 체험', exact: true }).click();
    await page.getByRole('button', { name: '구성표로', exact: true }).click();
    await expect(page).toHaveURL(/step=blueprint/);
    await expect(page.getByRole('heading', { name: '문항 구성표', exact: true })).toBeVisible();
    await expect(page.locator('[data-blueprint-row]')).toHaveCount(28);
    for (const number of [25, 27, 28]) {
      await expect(page.getByLabel(`${number}번 선택`)).toBeEnabled();
      await expect(page.getByLabel(`${number}번 선택`)).toBeChecked();
    }
  });
}

test('the real Mock handler receives the full blueprint and returns 28 canonical questions', async ({
  page,
}) => {
  const teacher = await mockTeacher(page);
  await page.goto('/mock/new');
  await page.getByLabel('시험지 이름').fill('합성 구성표 검증');
  await page.getByLabel('지문 텍스트 직접 입력 또는 추출 결과 수정').fill(wizardPassage);
  await advanceToMockConfirm(page);
  await page.getByLabel('출력 용지', { exact: true }).selectOption('B4');
  await page.getByLabel('문항 번호 방식').selectOption('sequential');
  await expect(page.getByText('0원 (합성 예시)', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: '예시 문항 생성', exact: true }).click();
  await expect(page.getByLabel('시험지 제목')).toHaveValue('합성 구성표 검증');
  expect(teacher.received).toHaveLength(1);
  expect(teacher.received[0].schemaVersion).toBe(2);
  expect(teacher.received[0].slots).toHaveLength(28);
  expect(teacher.received[0].slots.map((slot) => slot.number)).toEqual(
    Array.from({ length: 28 }, (_, i) => i + 1),
  );
  expect(teacher.received[0].settings.paper).toBe('B4');
  expect(teacher.received[0].slots.reduce((sum, slot) => sum + slot.points, 0)).toBe(63);
  expect(teacher.results[0]).toEqual({ count: 28, partial: false, model: 'mock/draft' });
  await expect(page.getByRole('button', { name: /PDF 미리보기/ })).toBeDisabled();
});

test('passage edits and long-group assignments survive history, mode changes and refresh', async ({
  page,
}) => {
  await page.goto('/mock/new');
  await page.getByLabel('지문 텍스트 직접 입력 또는 추출 결과 수정').fill(wizardPassage);
  await page.getByRole('button', { name: '지문 추가', exact: true }).click();
  await page.getByLabel('지문 이름', { exact: true }).fill('두 번째 원문');
  await page
    .getByLabel('지문 텍스트 직접 입력 또는 추출 결과 수정')
    .fill(wizardPassage + 'Second source.');
  await page.getByRole('button', { name: '구성표로', exact: true }).click();
  await page.getByLabel('42번 지문').selectOption({ label: '두 번째 원문' });
  await expect(page.getByLabel('41번 지문')).toHaveValue(
    await page.getByLabel('42번 지문').inputValue(),
  );
  await page.getByLabel('18번 배점').selectOption('3');
  await page.getByRole('button', { name: '고난도 (빈칸·순서·삽입)', exact: true }).click();
  await expect(page.getByText('선택 8문항 · 20점', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: '독해 전체 (28문항)', exact: true }).click();
  await expect(page.getByLabel('18번 배점')).toHaveValue('3');
  await page.getByRole('button', { name: '확인으로', exact: true }).click();
  await expect(page).toHaveURL(/step=confirm/);
  await page.reload();
  await expect(page).toHaveURL(/step=confirm/);
  await page.goBack();
  await expect(page).toHaveURL(/step=blueprint/);
  await expect(page.getByLabel('18번 배점')).toHaveValue('3');
  await page.getByRole('link', { name: '내신 대비', exact: true }).click();
  await page.getByRole('link', { name: '모의고사', exact: true }).click();
  await expect(page).toHaveURL(/step=blueprint/);
  await page.getByRole('button', { name: '이전 단계', exact: true }).click();
  await expect(page.getByLabel('지문 이름', { exact: true })).toHaveValue('두 번째 원문');
  await expect(page.getByLabel('지문 텍스트 직접 입력 또는 추출 결과 수정')).toHaveValue(
    wizardPassage + 'Second source.',
  );
  page.once('dialog', (dialog) => dialog.accept());
  await page.getByRole('button', { name: '현재 지문 삭제', exact: true }).click();
  await page.getByRole('button', { name: '구성표로', exact: true }).click();
  await expect(page.getByLabel('41번 지문')).toHaveValue('');
  await expect(page.getByRole('button', { name: '확인으로', exact: true })).toBeDisabled();
});

test('direct later URLs and empty custom selection cannot skip validation', async ({ page }) => {
  await page.goto('/mock/new?step=confirm');
  await expect(page).toHaveURL(/step=passages/);
  await expect(page.getByRole('button', { name: '구성표로', exact: true })).toBeDisabled();
  await page.getByRole('button', { name: '예시 지문으로 체험', exact: true }).click();
  await page.getByRole('button', { name: '구성표로', exact: true }).click();
  await page.getByRole('button', { name: '직접 고르기', exact: true }).click();
  await expect(page.getByRole('button', { name: '확인으로', exact: true })).toBeDisabled();
  await page.getByLabel('23번 선택').check();
  await page.getByRole('button', { name: '확인으로', exact: true }).click();
  await expect(page.getByText('1문항 · 2점', { exact: true })).toBeVisible();
});

test('partial Mock results retain a visible receipt after reload and stay review locked', async ({
  page,
}) => {
  const teacher = await mockTeacher(page, 'partial-failure');
  await page.goto('/mock/new');
  await page.getByRole('button', { name: '예시 지문으로 체험', exact: true }).click();
  await advanceToMockConfirm(page);
  await page.getByRole('button', { name: '예시 문항 생성', exact: true }).click();
  await expect(page.getByLabel('시험지 제목')).toBeVisible();
  expect(teacher.results[0].partial).toBe(true);
  expect(teacher.results[0].count).toBeGreaterThan(0);
  expect(teacher.results[0].count).toBeLessThan(28);
  await expect(page.getByText(/28문항 중 .*문항만 생성했습니다/)).toBeVisible();
  await page.reload();
  await expect(page.getByText(/28문항 중 .*문항만 생성했습니다/)).toBeVisible();
  await expect(page.getByRole('button', { name: /PDF 미리보기/ })).toBeDisabled();
});

test('canonical one-question output requires question review and warning acknowledgment', async ({
  page,
}) => {
  await mockTeacher(page);
  await page.goto('/mock/new');
  await page.getByRole('button', { name: '예시 지문으로 체험', exact: true }).click();
  await page.getByRole('button', { name: '구성표로', exact: true }).click();
  await page.getByRole('button', { name: '직접 고르기', exact: true }).click();
  await page.getByLabel('23번 선택').check();
  await page.getByRole('button', { name: '확인으로', exact: true }).click();
  await page.getByRole('button', { name: '예시 문항 생성', exact: true }).click();
  await expect(page.getByRole('button', { name: /PDF 미리보기/ })).toBeDisabled();
  await page.getByRole('checkbox', { name: '문제·정답·해설을 확인했어요', exact: true }).check();
  const acknowledgments = page.getByRole('button', { name: '문항 검토 후 경고 확인', exact: true });
  while (await acknowledgments.count()) await acknowledgments.first().click();
  await expect(page.getByRole('button', { name: /PDF 미리보기/ })).toBeEnabled();
});
