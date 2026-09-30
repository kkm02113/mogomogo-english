import type { SupabaseClient } from '@supabase/supabase-js';
import { ApiError } from '../http.ts';
import type { ChatMessage } from './prompt';

type ProviderOptions = { key?: string; fetchImpl?: typeof fetch };

export async function generateQuestions(messages: ChatMessage[], model: string, options: ProviderOptions = {}): Promise<string> {
  const key = options.key ?? process.env.OPENROUTER_API_KEY;
  if (!key) throw new ApiError('AI 키 연결 전입니다.', 503);
  if (!/^[a-z0-9][a-z0-9._:/-]{2,100}$/i.test(model)) throw new ApiError('AI 모델 설정을 확인해 주세요.', 503);
  let response: Response;
  try {
    response = await (options.fetchImpl || fetch)('https://openrouter.ai/api/v1/chat/completions', {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json', 'X-Title': 'Mogomogo English' },
      body: JSON.stringify({ model, messages, temperature: 0.35, max_tokens: 12000, response_format: { type: 'json_object' } }),
      signal: AbortSignal.timeout(90_000),
    });
  } catch { throw new ApiError('AI 응답이 지연되거나 연결이 끊겼습니다. 다시 시도해 주세요.', 504); }
  if (!response.ok) {
    if (response.status === 402) throw new ApiError('AI 이용 잔액을 확인해야 합니다. 운영자에게 알려 주세요.', 503);
    if (response.status === 429) throw new ApiError('AI 요청 한도에 도달했습니다. 잠시 후 다시 시도해 주세요.', 429);
    throw new ApiError('AI 서비스에 연결하지 못했습니다. 잠시 후 다시 시도해 주세요.', 502);
  }
  let data: { choices?: { message?: { content?: string }; finish_reason?: string }[] };
  try { data = await response.json(); } catch { throw new ApiError('AI 응답 형식이 올바르지 않습니다.', 502); }
  const choice = data.choices?.[0];
  if (choice?.finish_reason === 'length') throw new ApiError('AI 응답이 너무 길어 중단되었습니다. 문항 수를 줄여 다시 시도해 주세요.', 502);
  if (!choice?.message?.content) throw new ApiError('AI가 문항을 반환하지 않았습니다. 다시 시도해 주세요.', 502);
  return choice.message.content;
}

export async function reserveGenerationAttempt(client: SupabaseClient, limit: number): Promise<void> {
  const bounded = Number.isFinite(limit) ? Math.max(1, Math.min(100, Math.floor(limit))) : 30;
  const { data, error } = await client.rpc('reserve_generation_attempt', { p_limit: bounded });
  if (error || !data) {
    if (error?.message.includes('daily generation quota exceeded')) throw new ApiError('오늘의 AI 생성 한도를 사용했습니다. 내일 다시 이용해 주세요.', 429);
    throw new ApiError('AI 사용량을 확인하지 못했습니다.', 503);
  }
}
