import test from 'node:test';
import assert from 'node:assert/strict';
import { generateQuestions, reserveGenerationAttempt } from '../lib/generation/provider.ts';

const messages = [{ role: 'user' as const, content: 'Generate an item.' }];
test('provider refuses missing key without making a request', async () => {
  await assert.rejects(
    generateQuestions(messages, 'anthropic/claude-sonnet-5', {
      key: '',
      fetchImpl: (() => {
        throw new Error('unexpected fetch');
      }) as never,
    }),
    /연결/,
  );
});

test('provider maps billing, rate, truncated, and timeout failures', async () => {
  for (const [status, pattern] of [
    [402, /잔액/],
    [429, /요청|한도/],
  ] as const) {
    await assert.rejects(
      generateQuestions(messages, 'anthropic/claude-sonnet-5', {
        key: 'fake',
        fetchImpl: (async () => new Response('', { status })) as never,
      }),
      pattern,
    );
  }
  await assert.rejects(
    generateQuestions(messages, 'anthropic/claude-sonnet-5', {
      key: 'fake',
      fetchImpl: (async () =>
        Response.json({
          choices: [{ message: { content: '{}' }, finish_reason: 'length' }],
        })) as never,
    }),
    /길어/,
  );
  await assert.rejects(
    generateQuestions(messages, 'anthropic/claude-sonnet-5', {
      key: 'fake',
      fetchImpl: (async () => {
        throw new Error('network');
      }) as never,
    }),
    /연결|지연/,
  );
});

test('provider returns only complete JSON message content', async () => {
  const result = await generateQuestions(messages, 'anthropic/claude-sonnet-5', {
    key: 'fake',
    fetchImpl: (async () =>
      Response.json({
        choices: [
          {
            message: { content: JSON.stringify({ text: '{"questions":[]}' }) },
            finish_reason: 'stop',
          },
        ],
      })) as never,
  });
  assert.equal(result, '{"questions":[]}');
});

test('shared quota is reserved atomically via one database RPC', async () => {
  const client = {
    rpc: async (name: string, args: Record<string, unknown>) => {
      assert.equal(name, 'reserve_generation_attempt');
      assert.equal(args.p_limit, 30);
      return { data: true, error: null };
    },
  };
  await reserveGenerationAttempt(client as never, 30);
  await assert.rejects(
    reserveGenerationAttempt(
      {
        rpc: async () => ({ data: null, error: { message: 'daily generation quota exceeded' } }),
      } as never,
      30,
    ),
    /한도/,
  );
});
