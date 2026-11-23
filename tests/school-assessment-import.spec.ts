import { expect, test } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { createRenderHandler } from '../lib/render/handler';
import { renderExamPdf } from '../lib/render/server';
import type { SchoolAssessmentBundle } from '../lib/school/assessment';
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

function fullAssessmentBundle(): SchoolAssessmentBundle {
  const materials = ['paper designs', 'water samples', 'plant labels'];
  return {
    version: 1,
    title: '합성 내신 60문항',
    passages: materials.map((material, passageIndex) => {
      const text = `The students examined the ${material} and took notes to share with their classmates.`;
      return {
        label: `관찰 자료 ${passageIndex + 1}`,
        text,
        questions: Array.from({ length: 20 }, (_, index) => {
          const number = passageIndex * 20 + index + 1;
          const base = { explanation: '검증용 합성 해설입니다.', evidence: [text] };
          if (index < 8)
            return {
              ...base,
              type: 'choice',
              stem: `합성 문항 ${number}: 학생들이 살펴본 것은?`,
              choices: [material, 'class schedules', 'recipe cards', 'road maps', 'bus tickets'],
              answer: 1,
            };
          if (index < 14)
            return {
              ...base,
              type: 'short',
              stem: `합성 문항 ${number}: 관찰 대상을 원문에서 찾아 쓰시오.`,
              answer: material,
              rubric: [{ points: 2, criterion: '원문에 나온 대상을 쓰면 2점.' }],
            };
          return {
            ...base,
            type: 'written',
            stem: `합성 문항 ${number}: 학생들이 한 일을 영어 한 문장으로 쓰시오.`,
            answer: `The students examined the ${material} and took notes.`,
            wordRange: { min: 8, max: 15 },
            requiredWords: ['examined'],
            rubric: [{ points: 3, criterion: '살펴본 대상과 기록한 행동을 밝히면 3점.' }],
          };
        }),
      };
    }),
  };
}

test('a 3×20 assessment can be edited, reviewed and downloaded as both PDF variants', async ({
  page,
}) => {
  test.setTimeout(90_000);
  const generation = await mockTeacher(page);
  const render = createRenderHandler({ authenticate: async () => {}, render: renderExamPdf });
  await page.route('**/api/render', async (route) => {
    const request = route.request();
    const response = await render(
      new Request(request.url(), {
        method: request.method(),
        headers: await request.allHeaders(),
        body: request.postData(),
      }),
    );
    await route.fulfill({
      status: response.status,
      headers: Object.fromEntries(response.headers),
      body: Buffer.from(await response.arrayBuffer()),
    });
  });

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/school');
  await page.getByLabel('문항 파일 선택').setInputFiles({
    name: 'school-60.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(fullAssessmentBundle())),
  });
  await expect(page.getByText('지문 3개 · 문항 60개', { exact: true })).toBeVisible();
  for (const number of [1, 2, 3])
    await expect(
      page.getByText(`지문 ${number} · 관찰 자료 ${number} · 20문항`, { exact: true }),
    ).toBeVisible();
  await page
    .getByRole('checkbox', { name: '지문을 확인했고 수업에 사용할 권리가 있습니다.' })
    .check();
  await page.getByRole('button', { name: '가져온 문항 검토하기', exact: true }).click();

  const preview = page.getByRole('button', { name: 'PDF 미리보기', exact: true });
  const progress = page.getByRole('progressbar', { name: '검토 진행' });
  await expect(preview).toBeDisabled();
  await expect(progress).toHaveAttribute('max', '60');
  const navigation = page.getByRole('combobox', { name: '문항 이동' });
  await expect(navigation.getByRole('option')).toHaveCount(60);
  await navigation.selectOption({ label: '60번' });
  const reader = page.getByRole('region', { name: '문항 본문' });
  await expect(reader.getByText(/합성 문항 60:/)).toBeVisible();

  await page.getByText('일괄 작업 · 선택 0문항', { exact: true }).click();
  await page.getByRole('button', { name: '안전한 문항 일괄 검토', exact: true }).click();
  const confirmation = page.getByRole('alertdialog');
  await expect(confirmation).toContainText('60문항에 적용합니다.');
  await confirmation.getByRole('button', { name: '검토 완료로 표시', exact: true }).click();
  await expect(progress).toHaveAttribute('value', '60');
  await expect(preview).toBeEnabled();

  const editedStem = '60번 발문을 검토 후 수정했습니다.';
  await page.getByRole('button', { name: '문항 수정', exact: true }).click();
  await page.getByRole('textbox', { name: '문제', exact: true }).fill(editedStem);
  await expect(reader.getByText(editedStem, { exact: true })).toBeVisible();
  await expect(progress).toHaveAttribute('value', '59');
  await expect(preview).toBeDisabled();
  const warning = page.getByRole('button', { name: '문항 검토 후 경고 확인', exact: true });
  await expect(warning).toBeDisabled();
  await page.getByRole('button', { name: '검토 완료', exact: true }).click();
  await expect(progress).toHaveAttribute('value', '60');
  await expect(preview).toBeDisabled();
  await warning.click();
  await expect(preview).toBeEnabled();

  for (const variant of ['student', 'teacher'] as const) {
    const rendered = page.waitForResponse(
      (response) =>
        response.url().endsWith('/api/render') &&
        response.request().postDataJSON().variant === variant,
    );
    if (variant === 'student') await preview.click();
    else await page.getByRole('tab', { name: '정답·해설', exact: true }).click();
    const response = await rendered;
    expect(response.status()).toBe(200);
    const { exam } = response.request().postDataJSON();
    expect(
      exam.groups.map(({ questionIds }: { questionIds: string[] }) => questionIds.length),
    ).toEqual([20, 20, 20]);
    expect(exam.questions).toHaveLength(60);
    expect(exam.questions[59]).toMatchObject({
      reviewed: true,
      stem: editedStem,
      assessment: { kind: 'written' },
    });

    const bytes = await response.body();
    expect(bytes.subarray(0, 5).toString()).toBe('%PDF-');
    await expect(page.getByRole('img', { name: 'PDF 1쪽', exact: true })).toBeVisible({
      timeout: 30_000,
    });
    const downloaded = page.waitForEvent('download');
    await page.getByRole('button', { name: 'PDF 다운로드', exact: true }).click({
      timeout: 30_000,
    });
    const download = await downloaded;
    const path = await download.path();
    expect(path).not.toBeNull();
    expect(await readFile(path)).toEqual(bytes);
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  expect(generation.received).toHaveLength(0);
});
