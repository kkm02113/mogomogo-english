import { expect, test } from '@playwright/test';
import { mockTeacher } from './helpers/mock-generation';

test('a source-checked assessment opens with separate short and written review requirements', async ({
  page,
}) => {
  const generation = await mockTeacher(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/school');
  const upload = page.getByLabel('문항 파일 선택');
  const review = page.getByRole('button', { name: '가져온 문항 검토하기', exact: true });
  const rights = page.getByRole('checkbox', {
    name: '지문을 확인했고 수업에 사용할 권리가 있습니다.',
  });
  await upload.setInputFiles({
    name: 'exam.json',
    mimeType: 'application/json',
    buffer: Buffer.from('{}'),
  });
  const panel = page.getByRole('region', { name: '문항 초안 가져오기' });
  await expect(panel.getByRole('alert')).toContainText('출제안 JSON 형식');
  await expect(review).toBeDisabled();

  const source = 'Students took photographs to compare the shape of clouds on different days.';
  const bundle = {
    version: 1,
    title: '합성 내신 연습',
    passages: [
      {
        label: '관찰 기록',
        text: source,
        questions: [
          {
            type: 'short',
            stem: '학생들이 비교한 대상의 성질을 윗글에서 찾아 쓰시오.',
            answer: 'the shape of clouds',
            explanation: '구름의 모양을 비교했다.',
            evidence: [source],
            rubric: [{ points: 2, criterion: '원문의 네 단어를 쓰면 2점.' }],
          },
          {
            type: 'written',
            stem: '학생들이 기록을 남긴 이유를 설명하시오.',
            answer: 'The students wanted to compare the shape of clouds on different days.',
            explanation: '날마다 달라지는 구름의 모양을 관찰했다.',
            evidence: [source],
            wordRange: { min: 8, max: 15 },
            requiredWords: ['compare'],
            rubric: [
              { points: 2, criterion: '구름 모양을 여러 날 비교한 이유를 씀.' },
              { points: 1, criterion: '영작 조건을 충족함.' },
            ],
          },
        ],
      },
    ],
  };
  const file = {
    name: 'exam.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(bundle)),
  };
  await upload.setInputFiles(file);
  await expect(page.getByText('지문 1개 · 문항 2개')).toBeVisible();
  await expect(review).toBeDisabled();
  await page.getByText('지문 1 · 관찰 기록').click();
  await expect(page.getByText(source, { exact: true })).toBeVisible();
  await rights.check();
  await upload.setInputFiles(file);
  await expect(rights).not.toBeChecked();
  await rights.check();
  await review.click();
  await expect(page.getByRole('button', { name: 'PDF 미리보기', exact: true })).toBeDisabled();
  await expect(
    page.getByRole('region', { name: '문항 본문' }).getByText('단답형', { exact: true }),
  ).toBeVisible();
  await page.getByRole('combobox', { name: '문항 유형' }).selectOption({ label: '서술형' });
  await expect(
    page.getByRole('region', { name: '문항 본문' }).getByText('서술형', { exact: true }),
  ).toBeVisible();
  await expect(page.getByLabel('답안 조건')).toContainText('8~15단어');
  await expect(page.getByLabel('채점 기준')).toContainText('영작 조건');
  await page.getByRole('button', { name: '문항 수정', exact: true }).click();
  await expect(page.getByLabel('지문', { exact: true })).toHaveAttribute('readonly', '');
  await expect(page.getByLabel('예시 답안')).toBeEditable();
  await page.getByLabel('예시 답안').fill('No.');
  await expect(page.getByRole('button', { name: '검토 완료', exact: true })).toBeDisabled();
  expect(generation.received).toHaveLength(0);
});
