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
  if (origin && origin !== new URL(request.url).origin)
    throw new ApiError('허용되지 않은 요청입니다.', 403);
}

export async function readBody(request: Request, maxBytes = 200_000): Promise<unknown> {
  checkOrigin(request);
  if (!request.headers.get('content-type')?.includes('application/json'))
    throw new ApiError('JSON 입력이 필요합니다.', 415);
  if (Number(request.headers.get('content-length') || 0) > maxBytes)
    throw new ApiError('입력 내용이 너무 큽니다.', 413);
  const text = await request.text();
  if (new TextEncoder().encode(text).length > maxBytes)
    throw new ApiError('입력 내용이 너무 큽니다.', 413);
  try {
    return JSON.parse(text) as unknown;
  } catch {
    throw new ApiError('입력 형식이 올바르지 않습니다.');
  }
}
