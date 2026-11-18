import { z } from 'zod';

export class ApiError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

export function jsonResponse(body: unknown, status = 200) {
  return Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });
}

export function failure(error: unknown) {
  if (error instanceof ApiError) return jsonResponse({ error: error.message }, error.status);
  if (error instanceof z.ZodError)
    return jsonResponse({ error: '입력 내용을 확인해 주세요.' }, 400);
  console.error('Request failed', error instanceof Error ? error.name : 'unknown');
  return jsonResponse({ error: '서버 처리에 실패했습니다. 잠시 후 다시 시도해 주세요.' }, 503);
}

export function checkOrigin(request: Request) {
  const origin = request.headers.get('origin');
  if (
    request.headers.get('sec-fetch-site') === 'cross-site' ||
    (origin && origin !== new URL(request.url).origin)
  )
    throw new ApiError('허용되지 않은 요청입니다.', 403);
}

export async function readBody(request: Request, maxBytes = 200_000): Promise<unknown> {
  checkOrigin(request);
  const mediaType = request.headers.get('content-type')?.split(';', 1)[0].trim().toLowerCase();
  if (mediaType !== 'application/json') throw new ApiError('JSON 입력이 필요합니다.', 415);
  if (Number(request.headers.get('content-length') || 0) > maxBytes)
    throw new ApiError('입력 내용이 너무 큽니다.', 413);
  const reader = request.body?.getReader();
  if (!reader) throw new ApiError('입력 형식이 올바르지 않습니다.');
  const decoder = new TextDecoder('utf-8', { fatal: true });
  let bytes = 0;
  let text = '';
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > maxBytes) throw new ApiError('입력 내용이 너무 큽니다.', 413);
      text += decoder.decode(value, { stream: true });
    }
    return JSON.parse(text + decoder.decode()) as unknown;
  } catch (error) {
    void reader.cancel().catch(() => {});
    if (error instanceof ApiError) throw error;
    throw new ApiError('입력 형식이 올바르지 않습니다.');
  } finally {
    reader.releaseLock();
  }
}
