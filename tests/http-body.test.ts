import test from 'node:test';
import assert from 'node:assert/strict';
import { ApiError, readBody } from '../lib/http.ts';

function jsonRequest(body: BodyInit, headers: Record<string, string> = {}, stream = false) {
  return new Request('http://localhost/api/example', {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...headers },
    body,
    ...(stream ? { duplex: 'half' } : {}),
  } as RequestInit);
}

test('cancels an oversized JSON stream as soon as its byte budget is exhausted', async () => {
  let cancelCount = 0;
  let controller!: ReadableStreamDefaultController<Uint8Array>;
  const body = new ReadableStream<Uint8Array>({
    start(value) {
      controller = value;
      value.enqueue(new TextEncoder().encode('{"text":"가나다'));
    },
    cancel() {
      cancelCount++;
    },
  });
  let timeout: ReturnType<typeof setTimeout> | undefined;
  try {
    const result = Promise.race([
      readBody(jsonRequest(body, {}, true), 12),
      new Promise((_, reject) => {
        timeout = setTimeout(() => {
          controller.close();
          reject(new Error('reader waited for the end of an oversized stream'));
        }, 200);
      }),
    ]);
    await assert.rejects(result, (error) => error instanceof ApiError && error.status === 413);
    assert.equal(cancelCount, 1);
  } finally {
    clearTimeout(timeout);
  }
});

test('accepts UTF-8 split across chunks up to and including the JSON byte limit', async () => {
  const bytes = new TextEncoder().encode('{"text":"가"}');
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(bytes.subarray(0, 10));
      controller.enqueue(bytes.subarray(10));
      controller.close();
    },
  });
  assert.deepEqual(await readBody(jsonRequest(body, {}, true), bytes.length), { text: '가' });
});

test('rejects a cross-site browser request without an Origin header', async () => {
  await assert.rejects(
    readBody(jsonRequest('{}', { 'sec-fetch-site': 'cross-site' })),
    (error) => error instanceof ApiError && error.status === 403,
  );
});
