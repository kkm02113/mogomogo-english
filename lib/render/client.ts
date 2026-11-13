import { canExport, toExamV2, type Exam } from '../exam.ts';
import type { ExamV2 } from '../domain/exam-v2.ts';
import type { LayoutProfile } from './profile.ts';
import type { RenderVariant } from './types.ts';

export async function requestExamPdf(
  exam: Exam | ExamV2,
  variant: RenderVariant,
  profile: LayoutProfile,
  signal: AbortSignal,
): Promise<Uint8Array<ArrayBuffer>> {
  if (!canExport(exam)) throw new Error('모든 문항의 검토와 경고 확인을 마쳐 주세요.');
  const response = await fetch('/api/render', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ exam: toExamV2(exam), variant, profile }),
    cache: 'no-store',
    signal,
  });
  if (!response.ok) {
    let message = 'PDF를 만들지 못했습니다. 잠시 후 다시 시도해 주세요.';
    try {
      const data = (await response.json()) as { error?: unknown };
      if (typeof data.error === 'string') message = data.error;
    } catch {}
    throw new Error(message);
  }
  if (!response.headers.get('content-type')?.includes('application/pdf'))
    throw new Error('PDF 응답을 확인하지 못했습니다. 다시 시도해 주세요.');
  return new Uint8Array(await response.arrayBuffer());
}
