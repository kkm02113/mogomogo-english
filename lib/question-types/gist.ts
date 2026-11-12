import { defineType, nativeQuestionSchema, withRules } from './common.ts';

export const definition = defineType(
  'gist',
  '요지',
  '다음 글의 요지로 가장 적절한 것은?',
  2,
  '요지 유형의 5지 문항을 구조 필드와 함께 작성한다. 정답 검토는 교사가 한다.',
  nativeQuestionSchema('gist').superRefine(withRules()),
);
