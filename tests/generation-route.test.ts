import test from 'node:test';
import assert from 'node:assert/strict';
import { createGenerationHandler } from '../lib/generation/handler.ts';
import { ApiError } from '../lib/http.ts';
import { MockBackend } from '../lib/generation/mock/backend.ts';
import { generationRequest } from './fixtures/generation-request.ts';
import { examV2Schema } from '../lib/domain/exam-v2.ts';
import type { DraftInput, BackendOptions } from '../lib/contracts/generation.ts';

const passage =
  'Students compare evidence and revise their explanations before reaching a conclusion. '.repeat(
    8,
  );
const body = { passage, title: 'New mock exam', types: ['topic'], difficulty: '보통', count: 3 };
const request = (input: unknown = body, origin = 'https://example.test') =>
  new Request('https://example.test/api/generate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: origin },
    body: JSON.stringify(input),
  });
function fake(overrides: Record<string, unknown> = {}) {
  const calls: string[] = [];
  const backend = new MockBackend();
  const deps = {
    authenticate: async () => {
      calls.push('auth');
      return { client: {} as never, userId: 'teacher-a' };
    },
    getSettings: () => ({ keyPresent: false, dailyLimit: 30 }),
    getContext: async () => {
      calls.push('context');
      return [
        {
          documentId: '11111111-1111-4111-8111-111111111111',
          filename: 'source.pdf',
          page: 2,
          text: 'Example style',
        },
      ];
    },
    reserveAttempt: async () => {
      calls.push('quota');
    },
    backend: {
      draft: async (input: DraftInput, options: BackendOptions) => {
        calls.push('draft');
        return backend.draft(input, options);
      },
      solve: backend.solve.bind(backend),
      critique: backend.critique.bind(backend),
    },
    ...overrides,
  };
  return { handler: createGenerationHandler(deps as never), calls };
}
test('generation authenticates before any context or quota work', async () => {
  const { handler, calls } = fake({
    authenticate: async () => {
      throw new ApiError('로그인이 필요합니다.', 401);
    },
  });
  assert.equal((await handler(request())).status, 401);
  assert.deepEqual(calls, []);
});
test('Mock API works without key, charges once, returns compatible view with review metadata', async () => {
  const { handler, calls } = fake();
  const response = await handler(request());
  assert.equal(response.status, 200);
  const { exam, partial, failedSlots } = await response.json();
  assert.equal(exam.generation.model, 'mock/draft');
  assert.deepEqual(exam.generation.references, [
    { documentId: '11111111-1111-4111-8111-111111111111', page: 2 },
  ]);
  assert.equal(exam.questions[0].type, 'topic');
  assert.equal(exam.sourceV2.schemaVersion, 2);
  assert.ok(
    exam.questions.every(
      (q: { reviewed: boolean; verification: { verdict: string } }) => !q.reviewed,
    ),
  );
  assert.ok(
    exam.qualityWarnings.every((w: { acknowledgedAt: string | null }) => w.acknowledgedAt === null),
  );
  assert.equal(partial, false);
  assert.deepEqual(failedSlots, []);
  assert.deepEqual(calls, ['auth', 'context', 'quota', 'draft', 'draft', 'draft']);
});
test('generated exam retains verified official source metadata', async () => {
  const sources = [{ title: '공식 참고', url: 'https://www.ebsi.co.kr/example.pdf' }];
  const response = await fake().handler(request({ ...body, webSources: sources }));
  assert.equal(response.status, 200);
  assert.deepEqual((await response.json()).exam.generation.webSources, sources);
});
test('invalid Origin, invalid inputs and source links fail before quota', async () => {
  for (const [input, origin] of [
    [body, 'https://evil.example'],
    [{ ...body, passage: 'short' }, undefined],
    [{ ...body, webSources: [{ title: 'Fake', url: 'https://evil.example/exam' }] }, undefined],
    [{ schemaVersion: 2, ...generationRequest(61) }, undefined],
  ] as const) {
    const { handler, calls } = fake();
    assert.equal(
      (await handler(request(input, origin))).status,
      origin === 'https://evil.example' ? 403 : 400,
    );
    assert.deepEqual(calls, ['auth']);
  }
});
test('quota failure prevents every backend call', async () => {
  const { handler, calls } = fake({
    reserveAttempt: async () => {
      throw new ApiError('한도', 429);
    },
  });
  assert.equal((await handler(request())).status, 429);
  assert.deepEqual(calls, ['auth', 'context']);
});
test('critique failure keeps drafts with review warning and all drafts failing yields 502', async () => {
  const base = new MockBackend();
  const backend = {
    draft: base.draft.bind(base),
    solve: base.solve.bind(base),
    critique: async () => {
      throw new Error('synthetic');
    },
  };
  const response = await fake({ backend }).handler(request());
  assert.equal(response.status, 200);
  assert.ok(
    (await response.json()).exam.questions.every(
      (q: { reviewed: boolean; verification: { verdict: string } }) =>
        q.verification.verdict === 'review',
    ),
  );
  assert.equal(
    (await fake({ backend: new MockBackend({ scenario: 'all-failure' }) }).handler(request()))
      .status,
    502,
  );
});
test('five legacy questions use item units and one invalid draft retries only that unit', async () => {
  const backend = new MockBackend();
  const drafts: string[] = [];
  const response = await fake({
    backend: {
      draft: async (input: DraftInput, options: BackendOptions) => {
        drafts.push(input.slots[0].id);
        if (input.slots[0].number === 1 && input.attempt === 0)
          return {
            value: [],
            model: 'mock/draft',
            usage: { promptTokens: 0, completionTokens: 0, totalTokens: 0, costUsd: 0 },
          };
        return backend.draft(input, options);
      },
      solve: backend.solve.bind(backend),
      critique: backend.critique.bind(backend),
    },
  }).handler(request({ ...body, types: ['order', 'grammar', 'topic'], count: 5 }));
  assert.equal(response.status, 200);
  assert.equal((await response.json()).exam.questions.length, 5);
  assert.equal(drafts.length, 6);
  assert.equal(drafts[0], drafts.at(-1));
});
test('explicit v2 input returns canonical exam; default ignores keys and never calls a supplied legacy transport', async () => {
  const { handler } = fake({
    backend: undefined,
    getSettings: () => ({ keyPresent: true, model: 'fake/model', dailyLimit: 30 }),
    callModel: () => {
      throw new Error('NETWORK_SENTINEL');
    },
  });
  const response = await handler(request({ schemaVersion: 2, ...generationRequest(3) }));
  assert.equal(response.status, 200);
  const { exam } = await response.json();
  assert.equal(exam.schemaVersion, 2);
  assert.equal(examV2Schema.safeParse(exam).success, true);
  assert.equal(exam.generation.model, 'mock/draft');
});

test('approved context reaches draft-only as bounded style guidance without response persistence', async () => {
  const base = new MockBackend();
  const backend = {
    draft: async (input: DraftInput, options: BackendOptions) => {
      assert.equal(input.styleReferences?.length, 5);
      assert.equal(input.styleReferences[0].excerpt.length, 2500);
      assert.ok(input.styleReferences[0].excerpt.startsWith('PRIVATE_STYLE_SENTINEL'));
      return base.draft(input, options);
    },
    solve: base.solve.bind(base),
    critique: base.critique.bind(base),
  };
  const response = await fake({
    backend,
    getContext: async () =>
      Array.from({ length: 6 }, () => ({
        documentId: '11111111-1111-4111-8111-111111111111',
        filename: 'private.pdf',
        page: 1,
        text: 'PRIVATE_STYLE_SENTINEL'.repeat(200),
      })),
  }).handler(request());
  assert.equal(response.status, 200);
  assert.ok(!(await response.text()).includes('PRIVATE_STYLE_SENTINEL'));
});

test('legacy ten-item request preserves all six supported types and partial responses remain explicit', async () => {
  const types = ['order', 'grammar', 'topic', 'content', 'bracket', 'writing'];
  const response = await fake().handler(request({ ...body, types, count: 10 }));
  assert.equal(response.status, 200);
  const { exam } = await response.json();
  assert.equal(exam.questions.length, 10);
  assert.deepEqual([...new Set(exam.questions.map((q: { type: string }) => q.type))], types);
  const partial = await fake({ backend: new MockBackend({ scenario: 'partial-failure' }) }).handler(
    request(),
  );
  const result = await partial.json();
  assert.equal(partial.status, 200);
  assert.equal(result.partial, true);
  assert.equal(result.failedSlots.length, 1);
  assert.ok(result.exam.qualityWarnings.some((w: { reason: string }) => w.reason.includes('누락')));
});
