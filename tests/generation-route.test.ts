import test from 'node:test';
import assert from 'node:assert/strict';
import { createGenerationHandler } from '../lib/generation/handler.ts';
import { ApiError } from '../lib/http.ts';
import type { Exam } from '../lib/exam.ts';

const passage =
  'Students compare evidence and revise their explanations before reaching a conclusion. '.repeat(
    8,
  );
const body = { passage, title: 'New mock exam', types: ['topic'], difficulty: '보통', count: 3 };
const request = (input: unknown = body) =>
  new Request('https://example.test/api/generate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: 'https://example.test' },
    body: JSON.stringify(input),
  });
const questions = Array.from({ length: 3 }, () => ({
  type: 'topic',
  prompt: 'What is the main idea?',
  passage,
  choices: [
    'The importance of evidence',
    'The history of cities',
    'The price of books',
    'The speed of machines',
    'The shape of buildings',
  ],
  answer: '1',
  explanation: 'The text is about evidence.',
  evidence: 'Students compare evidence',
}));

function fake(overrides: Record<string, unknown> = {}) {
  const calls: string[] = [];
  const deps = {
    authenticate: async () => {
      calls.push('auth');
      return { client: {} as never, userId: 'teacher-a' };
    },
    getSettings: () => ({ keyPresent: true, model: 'test/model', dailyLimit: 30 }),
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
    callModel: async () => {
      calls.push('model');
      return JSON.stringify({ questions });
    },
    critique: async (exam: Exam) => {
      calls.push('critique');
      return [
        {
          id: crypto.randomUUID(),
          questionId: exam.questions[0].id,
          reason: 'Check answer',
          evidence: 'Teacher review required',
          acknowledgedAt: null,
        },
      ];
    },
    ...overrides,
  };
  return { handler: createGenerationHandler(deps as never), calls };
}

test('generation route authenticates before checking AI availability', async () => {
  const { handler, calls } = fake({
    authenticate: async () => {
      throw new ApiError('로그인이 필요합니다.', 401);
    },
    getSettings: () => ({ keyPresent: false, model: '', dailyLimit: 30 }),
  });
  assert.equal((await handler(request())).status, 401);
  assert.deepEqual(calls, []);
});

test('generation route reserves quota, validates output, and returns review metadata', async () => {
  const { handler, calls } = fake();
  const response = await handler(request());
  assert.equal(response.status, 200);
  const { exam } = (await response.json()) as { exam: Exam };
  assert.equal(exam.generation?.model, 'test/model');
  assert.deepEqual(exam.generation?.references, [
    { documentId: '11111111-1111-4111-8111-111111111111', page: 2 },
  ]);
  assert.equal(exam.qualityWarnings?.length, 1);
  assert.ok(exam.questions.every((question) => !question.reviewed));
  assert.deepEqual(calls, ['auth', 'context', 'quota', 'model', 'critique']);
});

test('generated exam keeps verified EBSi source links with its provenance', async () => {
  const sources = [
    {
      title: '2025 고2 영어 정답 및 해설',
      url: 'https://wdown.ebsi.co.kr/W61001/01exam/20250604/go2/eng_main_hsj_4A53HZ97_1.pdf',
    },
  ];
  const { handler } = fake();
  const response = await handler(request({ ...body, webSources: sources }));
  assert.equal(response.status, 200);
  const { exam } = (await response.json()) as { exam: Exam };
  assert.deepEqual(exam.generation?.webSources, sources);
});

test('generation refuses a non-EBSi source link before consuming quota', async () => {
  const { handler, calls } = fake();
  const response = await handler(
    request({ ...body, webSources: [{ title: 'Fake', url: 'https://evil.example/exam' }] }),
  );
  assert.equal(response.status, 400);
  assert.deepEqual(calls, ['auth']);
});

test('generation route refuses malformed output and never skips critique failure', async () => {
  const malformed = fake({ callModel: async () => JSON.stringify({ questions: [] }) });
  assert.equal((await malformed.handler(request())).status, 502);
  assert.ok(!malformed.calls.includes('critique'));
  const failedCritique = fake({
    critique: async () => {
      throw new ApiError('Review failed', 502);
    },
  });
  assert.equal((await failedCritique.handler(request())).status, 502);
});

test('generation retries one malformed draft without charging another quota attempt', async () => {
  let attempts = 0;
  const run = fake({
    callModel: async () => {
      attempts++;
      return JSON.stringify({ questions: attempts === 1 ? questions.slice(0, 2) : questions });
    },
  });
  const response = await run.handler(request());
  assert.equal(response.status, 200);
  assert.equal(attempts, 2);
  assert.equal(run.calls.filter((call) => call === 'quota').length, 1);
});

test('five requested questions are generated in smaller complete batches', async () => {
  const batches: number[] = [];
  const run = fake({
    callModel: async (messages: { role: string; content: string }[]) => {
      const input = JSON.parse(messages.find((message) => message.role === 'user')!.content);
      batches.push(input.count);
      return JSON.stringify({
        questions: Array.from({ length: input.count }, (_, index) => ({
          ...questions[0],
          type: input.requested_types[index % input.requested_types.length],
        })),
      });
    },
  });
  const response = await run.handler(
    request({ ...body, types: ['order', 'grammar', 'topic'], count: 5 }),
  );
  assert.equal(response.status, 200);
  assert.deepEqual(batches, [3, 2]);
  assert.equal(((await response.json()) as { exam: Exam }).exam.questions.length, 5);
  assert.equal(run.calls.filter((call) => call === 'quota').length, 1);
});
