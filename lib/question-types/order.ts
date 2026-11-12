import { defineType, nativeQuestionSchema, withRules } from './common.ts';
import { order } from './validators.ts';

export const definition = defineType(
  'order',
  '순서 배열',
  '주어진 글 다음에 이어질 글의 순서로 가장 적절한 것은?',
  2,
  '순서 배열 유형의 5지 문항을 구조 필드와 함께 작성한다. 정답 검토는 교사가 한다.',
  nativeQuestionSchema('order').superRefine(withRules(order())),
);
