import test from 'node:test';
import assert from 'node:assert/strict';
import { ApiError } from '../lib/http.ts';
import { requestCompletion } from '../lib/llm/client.ts';

const input = {
  role: 'generate' as const,
  messages: [{ role: 'user', content: 'synthetic' }],
  responseSchema: {
    name: 'answer',
    schema: {
      type: 'object',
      properties: { text: { type: 'string' } },
      required: ['text'],
      additionalProperties: false,
    },
  },
};

// A real pending transport keeps the event loop alive; these fakes do not.
async function withTransportWatchdog<T>(operation: Promise<T>): Promise<T> {
  let timer: ReturnType<typeof setTimeout>;
  const watchdog = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => reject(new Error('Fake transport did not settle')), 1_000);
  });
  try {
    return await Promise.race([operation, watchdog]);
  } finally {
    clearTimeout(timer!);
  }
}

test('enforces routing and schema while returning actual model and nullable usage', async () => {
  let body!: {
    provider: {
      data_collection: string;
      require_parameters: boolean;
      max_price: Record<string, number>;
    };
    response_format: { json_schema: { strict: boolean } };
  };
  const result = await requestCompletion(input, {
    key: 'fake',
    model: 'test/model',
    maxPrice: { prompt: 1, completion: 2 },
    fetchImpl: async (_url, init) => {
      body = JSON.parse(String(init?.body));
      return Response.json({
        model: 'actual/model',
        usage: { prompt_tokens: 3, cost: 0.1 },
        choices: [{ message: { content: '{"text":"ok"}', annotations: [] } }],
      });
    },
  });
  assert.deepEqual(body.provider, {
    data_collection: 'deny',
    require_parameters: true,
    max_price: { prompt: 1, completion: 2 },
  });
  assert.equal(body.response_format.json_schema.strict, true);
  assert.equal(result.model, 'actual/model');
  assert.deepEqual(result.usage, {
    promptTokens: 3,
    completionTokens: null,
    totalTokens: null,
    costUsd: 0.1,
  });
});

test('refuses native network and malformed JSON without exposing errors', async (t) => {
  let nativeCalls = 0;
  t.mock.method(globalThis, 'fetch', async () => {
    nativeCalls++;
    throw new Error('network sentinel');
  });
  await assert.rejects(requestCompletion(input, { key: 'fake', model: 'test/model' }), /허용/);
  assert.equal(nativeCalls, 0);
  await assert.rejects(
    requestCompletion(input, {
      key: 'fake',
      model: 'test/model',
      fetchImpl: async () => Response.json({ choices: [{ message: { content: 'not JSON' } }] }),
    }),
    /형식/,
  );
});

test('uses role model and falls back to the legacy model', async () => {
  const oldRole = process.env.LLM_MODEL_OCR;
  const oldFallback = process.env.OPENROUTER_MODEL;
  try {
    process.env.LLM_MODEL_OCR = 'role/model';
    process.env.OPENROUTER_MODEL = 'fallback/model';
    const models: string[] = [];
    const fetchImpl: typeof fetch = async (_url, init) => {
      models.push(JSON.parse(String(init?.body)).model);
      return Response.json({ choices: [{ message: { content: '{}' } }] });
    };
    await requestCompletion({ ...input, role: 'ocr' }, { key: 'fake', fetchImpl });
    delete process.env.LLM_MODEL_OCR;
    const result = await requestCompletion({ ...input, role: 'ocr' }, { key: 'fake', fetchImpl });
    assert.deepEqual(models, ['role/model', 'fallback/model']);
    assert.equal(result.model, null);
    assert.deepEqual(result.usage, {
      promptTokens: null,
      completionTokens: null,
      totalTokens: null,
      costUsd: null,
    });
  } finally {
    if (oldRole === undefined) delete process.env.LLM_MODEL_OCR;
    else process.env.LLM_MODEL_OCR = oldRole;
    if (oldFallback === undefined) delete process.env.OPENROUTER_MODEL;
    else process.env.OPENROUTER_MODEL = oldFallback;
  }
});

test('maps status, timeout and cancellation without leaking provider details', async () => {
  for (const status of [402, 429, 500]) {
    await assert.rejects(
      requestCompletion(input, {
        key: 'fake',
        model: 'test/model',
        fetchImpl: async () => new Response('secret', { status }),
      }),
      (error: unknown) =>
        error instanceof ApiError &&
        !error.message.includes('secret') &&
        error.status === (status === 402 ? 503 : status === 429 ? 429 : 502),
    );
  }
  const fetchImpl: typeof fetch = async (_url, init) =>
    new Promise((_resolve, reject) =>
      init?.signal?.addEventListener('abort', () => reject(new Error('secret'))),
    );
  await assert.rejects(
    withTransportWatchdog(
      requestCompletion(input, { key: 'fake', model: 'test/model', fetchImpl, timeoutMs: 1 }),
    ),
    /지연/,
  );
  const controller = new AbortController();
  const pending = requestCompletion(
    { ...input, signal: controller.signal },
    { key: 'fake', model: 'test/model', fetchImpl },
  );
  controller.abort();
  await assert.rejects(withTransportWatchdog(pending), /취소/);
});

test('default routing has price ceilings and injected native fetch still requires opt-in', async () => {
  const originalFetch = globalThis.fetch;
  let networkCalls = 0;
  globalThis.fetch = async () => {
    networkCalls++;
    throw new Error('network sentinel');
  };
  try {
    await assert.rejects(
      requestCompletion(input, { key: 'fake', model: 'test/model', fetchImpl: globalThis.fetch }),
      /허용/,
    );
    assert.equal(networkCalls, 0);
  } finally {
    globalThis.fetch = originalFetch;
  }
  let provider!: { max_price: Record<string, number> };
  await requestCompletion(input, {
    key: 'fake',
    model: 'test/model',
    fetchImpl: async (_url, init) => {
      provider = JSON.parse(String(init?.body)).provider;
      return Response.json({ choices: [{ message: { content: '{}' } }] });
    },
  });
  assert.deepEqual(provider.max_price, { prompt: 1, completion: 4 });
});

test('classifies cancellation and timeout during response body consumption', async () => {
  const makeFetch =
    (started: () => void): typeof fetch =>
    async (_url, init) => {
      const stream = new ReadableStream({
        start(streamController) {
          init?.signal?.addEventListener('abort', () =>
            streamController.error(new Error('aborted body')),
          );
          started();
        },
      });
      return new Response(stream);
    };
  const controller = new AbortController();
  let bodyStarted!: () => void;
  const started = new Promise<void>((resolve) => {
    bodyStarted = resolve;
  });
  const cancelled = requestCompletion(
    { ...input, signal: controller.signal },
    { key: 'fake', model: 'test/model', fetchImpl: makeFetch(bodyStarted) },
  );
  await started;
  controller.abort();
  await assert.rejects(
    withTransportWatchdog(cancelled),
    (error: unknown) => error instanceof ApiError && error.status === 499,
  );
  await assert.rejects(
    withTransportWatchdog(
      requestCompletion(input, {
        key: 'fake',
        model: 'test/model',
        fetchImpl: makeFetch(() => {}),
        timeoutMs: 5,
      }),
    ),
    (error: unknown) => error instanceof ApiError && error.status === 504,
  );
});

test('reports malformed response body as a safe 502', async () => {
  await assert.rejects(
    requestCompletion(input, {
      key: 'fake',
      model: 'test/model',
      fetchImpl: async () => new Response('invalid JSON'),
    }),
    (error: unknown) =>
      error instanceof ApiError && error.status === 502 && !error.message.includes('invalid JSON'),
  );
});
