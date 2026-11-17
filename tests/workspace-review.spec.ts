import { advanceToMockConfirm } from './helpers/mock-wizard';
import { test, expect } from '@playwright/test';
import { createSampleExam } from '../lib/sample';

for (const origin of ['saved', 'generated'] as const) {
  test(`${origin} exam edits survive A to B and browser history, including after reload`, async ({
    page,
  }) => {
    const a = { ...createSampleExam(), title: '합성 시험지 A', sample: origin === 'saved' };
    const b = { ...createSampleExam(), title: '합성 시험지 B' };
    await page.route('**/api/session', (route) =>
      route.fulfill({
        json: { signedIn: true, aiReady: true, email: 'teacher@example.test' },
      }),
    );
    await page.route('**/api/exams', (route) =>
      route.fulfill({
        json: { exams: origin === 'saved' ? [a, b] : [b] },
      }),
    );
    await page.route('**/api/generate', (route) => route.fulfill({ json: { exam: a } }));
    await page.goto('/mock/new');
    if (origin === 'saved') {
      await page.getByRole('link', { name: '내 시험지', exact: true }).click();
      await page
        .locator('.saved-card')
        .filter({ has: page.getByRole('heading', { name: a.title, exact: true }) })
        .getByRole('button', { name: /열어보기/ })
        .click();
    } else {
      await page
        .getByLabel('지문 텍스트 직접 입력 또는 추출 결과 수정')
        .fill(
          'Teachers compare evidence carefully before preparing classroom questions. '.repeat(12),
        );
      await advanceToMockConfirm(page);
      await page.getByRole('button', { name: /예시 문항 생성/ }).click();
    }
    await page.getByLabel('시험지 제목').fill('수정한 A 보존');
    await page.getByRole('checkbox', { name: '문제·정답·해설을 확인했어요' }).first().check();
    await page.getByRole('link', { name: '내 시험지', exact: true }).click();
    await page
      .locator('.saved-card')
      .filter({ has: page.getByRole('heading', { name: b.title, exact: true }) })
      .getByRole('button', { name: /열어보기/ })
      .click();
    await expect(page.getByLabel('시험지 제목')).toHaveValue(b.title);
    await page.goBack();
    await page.goBack();
    await expect(page.getByLabel('시험지 제목')).toHaveValue('수정한 A 보존');
    await expect(
      page.getByRole('checkbox', { name: '문제·정답·해설을 확인했어요' }).first(),
    ).toBeChecked();
    await page.goForward();
    await page.goForward();
    await expect(page.getByLabel('시험지 제목')).toHaveValue(b.title);
    await page.reload();
    await expect(page.getByLabel('시험지 제목')).toHaveValue(b.title);
    await page.goBack();
    await page.goBack();
    await expect(page.getByLabel('시험지 제목')).toHaveValue('수정한 A 보존');
    await expect(page.getByRole('button', { name: /PDF 미리보기/ })).toBeDisabled();
    if (origin === 'saved') {
      await page.getByRole('link', { name: '내 시험지', exact: true }).click();
      await page
        .locator('.saved-card')
        .filter({ has: page.getByRole('heading', { name: a.title, exact: true }) })
        .getByRole('button', { name: /열어보기/ })
        .click();
      await expect(page.getByLabel('시험지 제목')).toHaveValue('수정한 A 보존');
    }
  });
}

for (const failure of ['http', 'network'] as const) {
  test(`a ${failure} session failure hides private drafts and preserves them for a confirmed retry`, async ({
    page,
  }) => {
    let fail = false;
    await page.route('**/api/session', (route) =>
      fail
        ? failure === 'network'
          ? route.abort('failed')
          : route.fulfill({ status: 503, json: { error: 'Synthetic session failure' } })
        : route.fulfill({
            json: { signedIn: true, aiReady: false, email: 'teacher@example.test' },
          }),
    );
    await page.route('**/api/exams', (route) => route.fulfill({ json: { exams: [] } }));
    await page.goto('/mock/new');
    await page.getByRole('button', { name: '예시 시험지 열기', exact: true }).first().click();
    await page.getByLabel('시험지 제목').fill('PRIVATE_RETRY_EXAM');
    await expect
      .poll(() =>
        page.evaluate(() => {
          const raw = sessionStorage.getItem('mogo_workspace_v1');
          return raw ? JSON.parse(raw).exam?.title : null;
        }),
      )
      .toBe('PRIVATE_RETRY_EXAM');
    fail = true;
    await page.reload();
    await expect(page.locator('a.account-button')).toBeVisible();
    await expect(page.getByLabel('시험지 제목')).toHaveCount(0);
    await expect
      .poll(() =>
        page.evaluate(() => {
          const raw = sessionStorage.getItem('mogo_workspace_v1');
          return raw ? JSON.parse(raw).exam?.title : null;
        }),
      )
      .toBe('PRIVATE_RETRY_EXAM');
    fail = false;
    await page.reload();
    await expect(page.getByLabel('시험지 제목')).toHaveValue('PRIVATE_RETRY_EXAM');
    await expect(page.getByRole('button', { name: /PDF 미리보기/ })).toBeDisabled();
  });
}
