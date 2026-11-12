import { defineType, nativeQuestionSchema, withRules } from './common.ts';

export const definition = defineType(
  'claim',
  '주장',
  '다음 글에서 필자가 주장하는 바로 가장 적절한 것은?',
  2,
  '주장 유형의 5지 문항을 구조 필드와 함께 작성한다. 정답 검토는 교사가 한다.',
  nativeQuestionSchema('claim').superRefine(withRules()),
);
