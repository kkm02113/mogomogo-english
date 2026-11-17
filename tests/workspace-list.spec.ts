import { test, expect } from '@playwright/test';
import { createSampleExam } from '../lib/sample';

for (const screen of ['list', 'exam'] as const) {
  for (const failure of ['http', 'network'] as const) {
    test(`${screen} reports ${failure} list failure and retries without a false empty state`, async ({
      page,
    }) => {
      const exam = { ...createSampleExam(), title: '재시도로 불러온 시험지' };
      let failing = true;
      await page.route('**/api/session', (route) =>
        route.fulfill({
          json: { signedIn: true, aiReady: false, email: 'teacher@example.test' },
        }),
      );
      await page.route('**/api/exams', (route) =>
        failing
          ? failure === 'network'
            ? route.abort('failed')
            : route.fulfill({ status: 503, json: { error: 'Synthetic list failure' } })
          : route.fulfill({ json: { exams: [exam] } }),
      );
      await page.goto(screen === 'list' ? '/exams' : `/exams/${exam.id}`);
      const error = page
        .getByRole('alert')
        .filter({ hasText: '시험지 목록을 불러오지 못했습니다.' });
      await expect(error).toBeVisible();
      await expect(page.getByRole('heading', { name: '첫 시험지를 기다리고 있어요' })).toHaveCount(
        0,
      );
      await expect(page.getByText('시험지를 찾을 수 없습니다.', { exact: true })).toHaveCount(0);
      failing = false;
      await page.getByRole('button', { name: '다시 시도', exact: true }).click();
      if (screen === 'list')
        await expect(page.getByRole('heading', { name: exam.title, exact: true })).toBeVisible();
      else await expect(page.getByLabel('시험지 제목')).toHaveValue(exam.title);
      await expect(error).toHaveCount(0);
    });
  }
}
