import { ApiError } from '../http.ts';
import type { ReferenceParagraph } from './types';

const types = new Set(['order', 'grammar', 'topic', 'content', 'bracket', 'writing']);
export function prepareApproval(input: {
  paragraphs: ReferenceParagraph[];
  rightsConfirmed: boolean;
  questionTypes: string[];
}) {
  if (!input.rightsConfirmed) throw new ApiError('자료 보관과 AI 참고 전송 권한을 확인해 주세요.');
  if (
    !Array.isArray(input.questionTypes) ||
    input.questionTypes.some((type) => !types.has(type)) ||
    input.questionTypes.length > 6
  )
    throw new ApiError('문항 유형을 확인해 주세요.');
  if (!Array.isArray(input.paragraphs) || !input.paragraphs.length || input.paragraphs.length > 200)
    throw new ApiError('승인할 문단을 1~200개 선택해 주세요.');
  let total = 0;
  const paragraphs = input.paragraphs.map((item, ordinal) => {
    const text = typeof item.text === 'string' ? item.text.trim() : '';
    if (text.length < 10 || text.length > 10_000)
      throw new ApiError('문단은 10~10,000자여야 합니다.');
    if (item.page !== null && (!Number.isInteger(item.page) || item.page < 1 || item.page > 100))
      throw new ApiError('페이지 번호를 확인해 주세요.');
    total += text.length;
    return { ordinal, page: item.page, text };
  });
  if (total > 200_000) throw new ApiError('승인 텍스트는 200,000자를 넘을 수 없습니다.');
  return { paragraphs, questionTypes: [...new Set(input.questionTypes)] };
}
