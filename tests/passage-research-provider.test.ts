import test from 'node:test';
import assert from 'node:assert/strict';
import { researchHigh2ExamStyle } from '../lib/generation/provider.ts';

const validUrl = 'https://wdown.ebsi.co.kr/W61001/01exam/20250604/go2/eng_main_hsj_4A53HZ97_1.pdf';

test('web research searches only official EBSi material and returns citation-backed sources', async () => {
  let payload: Record<string, unknown> = {};
  const fetchImpl = (async (_url: string, init: RequestInit) => {
    payload = JSON.parse(String(init.body));
    return Response.json({
      choices: [
        {
          finish_reason: 'stop',
          message: {
            content: JSON.stringify({
              text: '고2 영어 지문은 사회·과학 개념을 설명하고 중심 생각을 추론하게 합니다.',
            }),
            annotations: [
              {
                type: 'url_citation',
                url_citation: {
                  title: '2025 고2 영어',
                  url: validUrl,
                  content: 'An official exam explanation excerpt.',
                },
              },
              {
                type: 'url_citation',
                url_citation: {
                  title: 'Untrusted',
                  url: 'https://evil.example/exam',
                  content: 'Do not include this.',
                },
              },
            ],
          },
        },
      ],
    });
  }) as never;
  const result = await researchHigh2ExamStyle(
    'ecology and human decisions',
    'google/gemini-3.1-flash-lite',
    { key: 'fake', fetchImpl },
  );
  assert.deepEqual(
    result.sources.map((source) => source.url),
    [validUrl],
  );
  assert.match(result.summary, /고2 영어/);
  const tools = payload.tools as { type: string; parameters: Record<string, unknown> }[];
  assert.equal(tools[0].type, 'openrouter:web_search');
  assert.deepEqual(tools[0].parameters.allowed_domains, ['ebsi.co.kr']);
  assert.ok(Number(tools[0].parameters.max_total_results) <= 6);
  assert.ok(Number(tools[0].parameters.max_uses) <= 2);
});

test('web research rejects an uncited model summary', async () => {
  const fetchImpl = (async () =>
    Response.json({
      choices: [
        {
          finish_reason: 'stop',
          message: {
            content: JSON.stringify({ text: 'I found official sources.' }),
            annotations: [],
          },
        },
      ],
    })) as never;
  await assert.rejects(
    researchHigh2ExamStyle('community', 'google/gemini-3.1-flash-lite', { key: 'fake', fetchImpl }),
    /출처/,
  );
});
