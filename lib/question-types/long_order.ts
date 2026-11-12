import { defineType, nativeQuestionSchema, withRules } from './common.ts';
import { order } from './validators.ts';

export const definition = defineType(
  'long_order',
  '장문 순서',
  '주어진 글 (A)에 이어질 내용을 순서에 맞게 배열한 것으로 가장 적절한 것은?',
  2,
  '장문 순서 유형의 5지 문항을 구조 필드와 함께 작성한다. 정답 검토는 교사가 한다.',
  nativeQuestionSchema('long_order').superRefine(withRules(order(true))),
);
