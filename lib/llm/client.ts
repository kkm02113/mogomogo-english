import { ApiError } from '../http.ts';
import { mockPreviewEnabled } from '../preview/mode.ts';

export type LlmRole = 'generate' | 'verify' | 'ocr' | 'parse' | 'judge';
export type LlmMessage = { role: string; content: unknown };
export type LlmSchema = { name: string; schema: Record<string, unknown> };
export type LlmUsage = {
  promptTokens: number | null;
  completionTokens: number | null;
  totalTokens: number | null;
  costUsd: number | null;
};
export type CompletionInput = {
  role: LlmRole;
  model?: string;
  messages: LlmMessage[];
  responseSchema: LlmSchema;
  signal?: AbortSignal;
  temperature?: number;
  maxTokens?: number;
  tools?: unknown[];
  maxToolCalls?: number;
};
export type CompletionOptions = {
  key?: string;
  model?: string;
  fetchImpl?: typeof fetch;
  allowNetwork?: boolean;
  maxPrice?: Record<string, number>;
  timeoutMs?: number;
};
export type CompletionResult = {
  text: string;
  model: string | null;
  annotations: unknown[];
  usage: LlmUsage;
};

export async function requestCompletion(
  input: CompletionInput,
  options: CompletionOptions = {},
): Promise<CompletionResult> {
  if (mockPreviewEnabled())
    throw new ApiError('Mock 테스트에서는 실제 모델을 사용하지 않습니다.', 503);
  const key = options.key ?? process.env.OPENROUTER_API_KEY;
  if (!key) throw new ApiError('AI 키 연결 전입니다.', 503);
  const model =
    input.model ??
    options.model ??
    process.env[`LLM_MODEL_${input.role.toUpperCase()}`] ??
    process.env.OPENROUTER_MODEL;
  if (!model || !/^[a-z0-9][a-z0-9._:/-]{2,100}$/i.test(model))
    throw new ApiError('AI 모델 설정을 확인해 주세요.', 503);
  if ((!options.fetchImpl || options.fetchImpl === globalThis.fetch) && !options.allowNetwork)
    throw new ApiError('AI 네트워크 호출이 허용되지 않았습니다.', 503);
  const timeout = AbortSignal.timeout(options.timeoutMs ?? 90_000);
  const signal = input.signal ? AbortSignal.any([input.signal, timeout]) : timeout;
  const throwIfAborted = () => {
    if (input.signal?.aborted) throw new ApiError('AI 요청이 취소되었습니다.', 499);
    if (timeout.aborted)
      throw new ApiError('AI 응답이 지연되거나 연결이 끊겼습니다. 다시 시도해 주세요.', 504);
  };
  throwIfAborted();
  let response: Response;
  try {
    response = await (options.fetchImpl ?? fetch)('https://openrouter.ai/api/v1/chat/completions', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${key}`,
        'Content-Type': 'application/json',
        'X-Title': 'Mogomogo English',
      },
      body: JSON.stringify({
        model,
        messages: input.messages,
        temperature: input.temperature,
        max_tokens: input.maxTokens,
        tools: input.tools,
        max_tool_calls: input.maxToolCalls,
        provider: {
          data_collection: 'deny',
          require_parameters: true,
          // Per-million-token safety ceilings, not current provider price quotes.
          max_price: options.maxPrice ?? { prompt: 1, completion: 4 },
        },
        response_format: {
          type: 'json_schema',
          json_schema: { ...input.responseSchema, strict: true },
        },
      }),
      signal,
    });
  } catch {
    throwIfAborted();
    throw new ApiError('AI 응답이 지연되거나 연결이 끊겼습니다. 다시 시도해 주세요.', 504);
  }
  throwIfAborted();
  if (!response.ok) {
    if (response.status === 402)
      throw new ApiError('AI 이용 잔액을 확인해야 합니다. 운영자에게 알려 주세요.', 503);
    if (response.status === 429)
      throw new ApiError('AI 요청 한도에 도달했습니다. 잠시 후 다시 시도해 주세요.', 429);
    throw new ApiError('AI 서비스에 연결하지 못했습니다. 잠시 후 다시 시도해 주세요.', 502);
  }
  let data: unknown;
  try {
    data = await response.json();
  } catch {
    throwIfAborted();
    throw new ApiError('AI 응답 형식이 올바르지 않습니다.', 502);
  }
  throwIfAborted();
  const record = (value: unknown): Record<string, unknown> =>
    value !== null && typeof value === 'object' && !Array.isArray(value)
      ? (value as Record<string, unknown>)
      : {};
  const envelope = record(data);
  const choice = record(Array.isArray(envelope.choices) ? envelope.choices[0] : undefined);
  const message = record(choice.message);
  const usage = record(envelope.usage);
  if (choice?.finish_reason === 'length')
    throw new ApiError('AI 응답이 너무 길어 중단되었습니다. 다시 시도해 주세요.', 502);
  const text = message.content;
  if (typeof text !== 'string' || !text)
    throw new ApiError('AI 응답 형식이 올바르지 않습니다.', 502);
  try {
    JSON.parse(text);
  } catch {
    throw new ApiError('AI 응답 형식이 올바르지 않습니다.', 502);
  }
  const numberOrNull = (value: unknown) =>
    typeof value === 'number' && Number.isFinite(value) ? value : null;
  return {
    text,
    model: typeof envelope.model === 'string' ? envelope.model : null,
    annotations: Array.isArray(message.annotations) ? message.annotations : [],
    usage: {
      promptTokens: numberOrNull(usage.prompt_tokens),
      completionTokens: numberOrNull(usage.completion_tokens),
      totalTokens: numberOrNull(usage.total_tokens),
      costUsd: numberOrNull(usage.cost),
    },
  };
}
