import { defineType, nativeQuestionSchema, withRules } from './common.ts';
import { summary } from './validators.ts';

export const definition = defineType(
  'summary',
  '요약',
  '다음 글을 요약한 문장의 빈칸 (A), (B)에 들어갈 말로 가장 적절한 것은?',
  2,
  '요약 유형의 5지 문항을 구조 필드와 함께 작성한다. 정답 검토는 교사가 한다.',
  nativeQuestionSchema('summary').superRefine(withRules(summary)),
);
