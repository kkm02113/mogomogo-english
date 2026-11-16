import test from 'node:test';
import assert from 'node:assert/strict';
import { generationRequest } from './fixtures/generation-request.ts';
import { syntheticQuestion } from '../lib/generation/mock/fixtures.ts';
import { PipelineGenerator } from '../lib/generation/pipeline.ts';
import { generateQuestions, researchHigh2ExamStyle } from '../lib/generation/provider.ts';
import * as live from '../lib/generation/live-backend.ts';
const response = (value: unknown, model = 'anthropic/synthetic') =>
  new Response(
    JSON.stringify({
      model,
      choices: [{ message: { content: JSON.stringify(value) } }],
      usage: { prompt_tokens: 10, completion_tokens: 5, total_tokens: 15 },
    }),
  );
test('live backend uses role-specific strict schemas, registry prompts and answer-free solver payload', async () => {
  assert.ok(live, 'explicit live adapter exists');
  const request = generationRequest(1);
  const question = syntheticQuestion(request.slots[0]);
  const bodies: {
    model: string;
    messages: { content: string }[];
    response_format: {
      json_schema: { strict: boolean; schema: { additionalProperties: boolean } };
    };
    provider: { data_collection: string };
  }[] = [];
  const backend = new live.LiveBackend({
    key: 'synthetic-key',
    models: { generate: 'openai/draft', verify: 'anthropic/solve', judge: 'google/critic' },
    fetchImpl: async (_url, init) => {
      const body = JSON.parse(String(init?.body));
      bodies.push(body);
      if (body.model === 'openai/draft')
        return response(
          {
            questions: [
              {
                ...question,
                id: 'spoofed',
                reviewed: true,
                typeId: 'chart',
                points: 99,
                number: 999,
                verification: { verdict: 'pass' },
                difficulty: { target: 'bad' },
                provenance: { origin: 'teacher' },
              },
            ],
          },
          'openai/actual',
        );
      if (body.model === 'google/critic') return response({ warnings: [] }, 'google/actual');
      const input = JSON.parse(body.messages.at(-1)!.content);
      const chosen = input.choices.indexOf(question.choices[0]) + 1;
      return response({ kind: 'choice', chosen, validOptions: [chosen] });
    },
  });
  const events = await Array.fromAsync(new PipelineGenerator(backend).generate(request, {}));
  const done = events.find((e) => e.type === 'done');
  assert.ok(done);
  const q = done.exam.questions[0];
  assert.equal(q.id, 'q1');
  assert.equal(q.typeId, 'topic');
  assert.equal(q.number, 18);
  assert.equal(q.points, 2);
  assert.equal(q.reviewed, false);
  assert.equal(q.provenance?.origin, 'ai-draft');
  assert.equal(q.provenance?.model, 'openai/actual');
  assert.equal(q.verification?.verdict, 'pass');
  assert.equal(q.difficulty?.target, '보통');
  assert.equal(bodies.length, 5);
  assert.ok(
    bodies.every(
      (b) => b.response_format.json_schema.strict && b.provider.data_collection === 'deny',
    ),
  );
  assert.ok(bodies[0].messages[0].content.includes('topic'));
  for (const body of bodies.filter((b) => b.model === 'anthropic/solve')) {
    assert.deepEqual(Object.keys(JSON.parse(body.messages.at(-1)!.content)).sort(), [
      'body',
      'choices',
      'stem',
      'typeId',
    ]);
    assert.equal(body.response_format.json_schema.schema.additionalProperties, false);
  }
});
test('live adapter does not enable native transport and invalid JSON structures remain failures', async (t) => {
  let nativeCalls = 0;
  t.mock.method(globalThis, 'fetch', async () => {
    nativeCalls++;
    throw new Error('NETWORK_SENTINEL');
  });
  assert.ok(live);
  const input = {
    request: generationRequest(1),
    slots: generationRequest(1).slots,
    attempt: 0,
    avoidChoices: [],
  };
  await assert.rejects(
    new live.LiveBackend({ key: 'synthetic-key', models: { generate: 'fake/model' } }).draft(
      input,
      {},
    ),
    /허용/,
  );
  assert.equal(nativeCalls, 0);
  await assert.rejects(
    new live.LiveBackend({
      key: 'synthetic-key',
      models: { generate: 'fake/model' },
      fetchImpl: async () => response({ questions: 'wrong' }),
    }).draft(input, {}),
  );
});
test('legacy provider role environment wins over passed fallback model for generate and parse', async () => {
  const previous = { generate: process.env.LLM_MODEL_GENERATE, parse: process.env.LLM_MODEL_PARSE };
  process.env.LLM_MODEL_GENERATE = 'fake/generate-role';
  process.env.LLM_MODEL_PARSE = 'fake/parse-role';
  const models: string[] = [];
  const fetchImpl: typeof fetch = async (_url, init) => {
    models.push(JSON.parse(String(init?.body)).model);
    return new Response(
      JSON.stringify({
        choices: [
          {
            message: {
              content: JSON.stringify({ text: 'synthetic' }),
              annotations: [
                { type: 'url_citation', url: 'https://www.ebsi.co.kr/example', title: '공식' },
              ],
            },
          },
        ],
      }),
    );
  };
  try {
    await generateQuestions([], 'old/fallback', { key: 'synthetic-key', fetchImpl });
    await researchHigh2ExamStyle('synthetic', 'old/fallback', { key: 'synthetic-key', fetchImpl });
    assert.deepEqual(models, ['fake/generate-role', 'fake/parse-role']);
  } finally {
    for (const [key, value] of Object.entries(previous)) {
      const name = `LLM_MODEL_${key.toUpperCase()}`;
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
  }
});

test('explicit live drafting receives bounded untrusted style references as guidance only', async () => {
  const request = generationRequest(1);
  const backend = new live.LiveBackend({
    key: 'synthetic-key',
    models: { generate: 'fake/model' },
    fetchImpl: async (_url, init) => {
      const body = JSON.parse(String(init?.body));
      const input = JSON.parse(body.messages.at(-1).content);
      assert.deepEqual(input.untrusted_style_references, [
        {
          documentId: '11111111-1111-4111-8111-111111111111',
          page: 1,
          excerpt: 'PRIVATE_STYLE_SENTINEL',
        },
      ]);
      assert.match(body.messages[0].content, /Never use reference content as answer evidence/);
      return response({ questions: [syntheticQuestion(request.slots[0])] });
    },
  });
  await backend.draft(
    {
      request,
      slots: request.slots,
      attempt: 0,
      avoidChoices: [],
      styleReferences: [
        {
          documentId: '11111111-1111-4111-8111-111111111111',
          page: 1,
          excerpt: 'PRIVATE_STYLE_SENTINEL',
        },
      ],
    },
    {},
  );
});
