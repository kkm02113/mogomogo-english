import test from 'node:test';
import assert from 'node:assert/strict';
import { createPassageDraftHandler } from '../lib/generation/passage-draft.ts';
import { ApiError } from '../lib/http.ts';

const originalPassage = `A neighborhood library placed a small table near its entrance where visitors could leave notes about books they had enjoyed. At first, the staff expected the table to help readers choose titles more quickly. Instead, the notes began to change how people talked to one another. A visitor who disagreed with a recommendation would often add a reason, and another reader might respond with a different example. Over time, these exchanges made the library feel less like a storehouse and more like a shared conversation. The staff noticed that even books with few borrowers received attention when someone described a surprising question inside them. The table did not offer a ranking or a perfect guide to reading. It gave visitors a reason to explain their choices and consider the experiences of people they had never met. This suggests that a simple tool can become valuable when it invites participation rather than merely providing information. A useful public space, in other words, can be shaped by what its visitors contribute to it.`;
const officialSource = {
  title: '2025 고2 영어 정답 및 해설',
  url: 'https://wdown.ebsi.co.kr/W61001/01exam/20250604/go2/eng_main_hsj_4A53HZ97_1.pdf',
  excerpt: 'Official exam commentary on reading question types and themes.',
};
const request = (body: unknown) =>
  new Request('https://example.test/api/passages/draft', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: 'https://example.test' },
    body: JSON.stringify(body),
  });
const input = { topic: 'community spaces and reading', difficulty: '보통', seedText: '' };

function fixture(overrides: Record<string, unknown> = {}) {
  const events: string[] = [];
  const deps = {
    authenticate: async () => {
      events.push('auth');
      return { client: {} as never, userId: 'teacher-a' };
    },
    getSettings: () => ({
      keyPresent: true,
      model: 'google/gemini-3.1-flash-lite',
      dailyLimit: 30,
    }),
    getContext: async () => {
      events.push('context');
      return [];
    },
    reserveAttempt: async () => {
      events.push('quota');
    },
    research: async () => {
      events.push('research');
      return {
        summary: 'Recent high 2 exams use conceptual explanation and a clear turn in reasoning.',
        sources: [officialSource],
      };
    },
    draft: async () => {
      events.push('draft');
      return JSON.stringify({ title: 'A Library of Conversations', passage: originalPassage });
    },
    ...overrides,
  };
  return { handler: createPassageDraftHandler(deps as never), events };
}

test('passage draft authenticates before using the model or quota', async () => {
  const { handler, events } = fixture({
    authenticate: async () => {
      throw new ApiError('로그인이 필요합니다.', 401);
    },
  });
  assert.equal((await handler(request(input))).status, 401);
  assert.deepEqual(events, []);
});

test('passage draft returns a new passage with verified official sources for teacher review', async () => {
  const { handler, events } = fixture();
  const response = await handler(request(input));
  assert.equal(response.status, 200);
  const result = (await response.json()) as {
    title: string;
    passage: string;
    sources: { url: string }[];
    researchSummary: string;
  };
  assert.equal(result.title, 'A Library of Conversations');
  assert.equal(result.passage, originalPassage);
  assert.deepEqual(
    result.sources.map((source) => source.url),
    [officialSource.url],
  );
  assert.match(result.researchSummary, /conceptual explanation/);
  assert.deepEqual(events, ['auth', 'context', 'quota', 'research', 'draft']);
});

test('passage draft rejects an unsupported topic before reserving quota', async () => {
  const { handler, events } = fixture();
  assert.equal((await handler(request({ ...input, topic: 'x' }))).status, 400);
  assert.deepEqual(events, ['auth']);
});

test('passage draft refuses a passage copied from a cited source', async () => {
  const { handler } = fixture({
    research: async () => ({
      summary: 'Exam themes',
      sources: [{ ...officialSource, excerpt: originalPassage }],
    }),
  });
  const response = await handler(request(input));
  assert.equal(response.status, 502);
  assert.match(((await response.json()) as { error: string }).error, /겹|생성/);
});

test('passage draft refuses a short or non-English model response', async () => {
  const { handler } = fixture({
    draft: async () => JSON.stringify({ title: 'Too short', passage: 'This is too short.' }),
  });
  assert.equal((await handler(request(input))).status, 502);
});
