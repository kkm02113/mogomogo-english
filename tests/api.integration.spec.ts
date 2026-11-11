import { test, expect } from '@playwright/test';

const base = 'http://127.0.0.1:3001';

test('public session reports guest mode and private APIs reject guests', async ({ request }) => {
  const session = await request.get(`${base}/api/session`);
  expect(session.status()).toBe(200);
  expect(await session.json()).toMatchObject({ signedIn: false, aiReady: false });

  const exams = await request.get(`${base}/api/exams`);
  expect(exams.status()).toBe(401);
  const references = await request.get(`${base}/api/references`);
  expect(references.status()).toBe(401);
  const generated = await request.post(`${base}/api/generate`, {
    data: {
      passage: 'word '.repeat(60),
      title: '',
      types: ['topic'],
      difficulty: '보통',
      count: 3,
    },
  });
  expect(generated.status()).toBe(401);
});
