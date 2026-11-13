import test from 'node:test';
import assert from 'node:assert/strict';
import { createRenderHandler } from '../lib/render/handler.ts';
import { examFixture } from './fixtures/exam-v2.ts';

const ready = () => {
  const exam = examFixture();
  exam.questions.forEach((q) => (q.reviewed = true));
  return exam;
};
const request = (body: unknown, origin = 'http://localhost') =>
  new Request('http://localhost/api/render', {
    method: 'POST',
    headers: { 'content-type': 'application/json', origin },
    body: JSON.stringify(body),
  });
test('enforces origin and review before rendering and returns a no-store PDF', async () => {
  let calls = 0;
  const handler = createRenderHandler({
    authenticate: async () => ({}),
    render: async () => {
      calls++;
      return new Uint8Array([37, 80, 68, 70]);
    },
  });
  assert.equal(
    (await handler(request({ exam: ready(), variant: 'student' }, 'https://evil.example'))).status,
    403,
  );
  assert.equal((await handler(request({ exam: examFixture(), variant: 'student' }))).status, 400);
  assert.equal(calls, 0);
  const response = await handler(request({ exam: ready(), variant: 'student' }));
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('content-type'), 'application/pdf');
  assert.equal(response.headers.get('cache-control'), 'no-store');
});

test('requires authentication for private input and allows a reviewed sample for guests', async () => {
  let calls = 0;
  const handler = createRenderHandler({
    authenticate: async () => {
      calls++;
      throw new Error('unauthorized');
    },
    render: async () => new Uint8Array([1]),
  });
  const sample = { ...ready(), sample: true };
  assert.equal((await handler(request({ exam: sample, variant: 'teacher' }))).status, 200);
  assert.equal(calls, 0);
  assert.notEqual((await handler(request({ exam: ready(), variant: 'teacher' }))).status, 200);
  assert.equal(calls, 1);
});

test('rejects unacknowledged warnings, malformed inputs and wrong content type', async () => {
  const handler = createRenderHandler({
    authenticate: async () => ({}),
    render: async () => {
      throw new Error('must not render');
    },
  });
  const exam = {
    ...ready(),
    qualityWarnings: [
      { id: 'w1', questionId: 'q1', reason: '확인', evidence: '', acknowledgedAt: null },
    ],
  };
  assert.equal((await handler(request({ exam, variant: 'student' }))).status, 400);
  assert.equal((await handler(request({ exam: ready(), variant: 'invalid' }))).status, 400);
  assert.equal(
    (await handler(new Request('http://localhost/api/render', { method: 'POST', body: '{}' })))
      .status,
    415,
  );
  assert.equal(
    (
      await handler(
        new Request('http://localhost/api/render', {
          method: 'POST',
          headers: { 'content-type': 'application/json', 'content-length': '2000001' },
          body: '{}',
        }),
      )
    ).status,
    413,
  );
});

test('passes the request abort signal and returns a generic error', async () => {
  const controller = new AbortController();
  const handler = createRenderHandler({
    authenticate: async () => ({}),
    render: async (_exam, _variant, _profile, signal) => {
      assert.equal(signal?.aborted, true);
      throw new Error('private content');
    },
  });
  controller.abort();
  const req = new Request('http://localhost/api/render', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ exam: ready(), variant: 'student' }),
    signal: controller.signal,
  });
  const response = await handler(req);
  assert.equal(response.status, 503);
  assert.doesNotMatch(await response.text(), /private content/);
  assert.equal(response.headers.get('cache-control'), 'no-store');
});
