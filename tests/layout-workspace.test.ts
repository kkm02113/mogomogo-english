import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import test from 'node:test';
import { defaultExamSettings } from '../lib/domain/exam-v2.ts';
import { defaultLayoutProfile } from '../lib/render/defaults.ts';
import { saveLayoutSchema, type SaveLayout } from '../lib/format-import/layout-workspace.ts';
import { createLayoutHandlers } from '../lib/format-import/layout-handler.ts';
import { ApiError } from '../lib/http.ts';

const profile = defaultLayoutProfile(defaultExamSettings);
const id = randomUUID();
const save = { id, name: '합성 양식', profile, confirmed: true };

test('a saved layout accepts only confirmed layout rules and neutral placeholder headings', () => {
  assert.ok(saveLayoutSchema.safeParse(save).success);
  for (const value of [
    { ...save, confirmed: false },
    { ...save, originalPreview: 'original' },
    { ...save, profile: { ...profile, confidence: { 'source passage': 0.8 } } },
    {
      ...save,
      profile: {
        ...profile,
        header: { lines: [{ ...profile.header.lines[0], template: 'Source passage' }], rule: true },
      },
    },
  ])
    assert.equal(saveLayoutSchema.safeParse(value).success, false);
});

test('layout mutations authenticate, validate JSON before writing, and exclude the source', async () => {
  const writes: unknown[] = [];
  const store = {
    list: async () => [],
    save: async (input: SaveLayout) => {
      writes.push(input);
      return { id, name: input.name, profile };
    },
    remove: async () => false,
  };
  const handlers = createLayoutHandlers(async () => store);
  const post = (value: unknown, origin = 'http://localhost') =>
    new Request('http://localhost/api/layout-profiles', {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin },
      body: JSON.stringify(value),
    });
  assert.equal((await handlers.POST(post(save, 'http://elsewhere.test'))).status, 403);
  assert.equal((await handlers.POST(post({ ...save, original: 'origin' }))).status, 400);
  assert.equal(writes.length, 0);
  const created = await handlers.POST(post(save));
  assert.equal(created.status, 201);
  assert.equal(created.headers.get('cache-control'), 'no-store');
  assert.deepEqual(writes, [save]);
  const noAccount = createLayoutHandlers(async () => {
    throw new ApiError('로그인이 필요합니다.', 401);
  });
  assert.equal((await noAccount.GET()).status, 401);
});

test('render resolves only an owned layout and preserves the review gate', async () => {
  const { createSampleExam } = await import('../lib/sample.ts');
  const { toExamV2 } = await import('../lib/exam.ts');
  const { createRenderHandler } = await import('../lib/render/handler.ts');
  const sample = createSampleExam();
  const request = (reviewed: boolean) => {
    const exam = toExamV2({
      ...sample,
      questions: sample.questions.map((question) => ({ ...question, reviewed })),
    });
    return new Request('http://localhost/api/render', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        exam: { ...exam, settings: { ...exam.settings, layoutProfileId: id } },
        variant: 'student',
        profile,
      }),
    });
  };
  let lookups = 0;
  const owned = {
    ...profile,
    page: { ...profile.page, margin: { ...profile.page.margin, left: 21 } },
  };
  const render = createRenderHandler({
    authenticate: async () => {},
    loadLayout: async () => {
      lookups++;
      if (lookups === 1) throw new ApiError('저장한 양식을 찾을 수 없습니다.', 404);
      return owned;
    },
    render: async (_exam, _variant, selected) => {
      assert.equal(selected, owned);
      return new Uint8Array([37]);
    },
  });
  assert.equal((await render(request(false))).status, 400);
  assert.equal(lookups, 0);
  assert.equal((await render(request(true))).status, 404);
  assert.equal((await render(request(true))).status, 200);
});
