import { defineType, nativeQuestionSchema, withRules } from './common.ts';

export const definition = defineType(
  'long_title',
  '장문 제목',
  '윗글의 제목으로 가장 적절한 것은?',
  2,
  '장문 제목 유형의 5지 문항을 구조 필드와 함께 작성한다. 정답 검토는 교사가 한다.',
  nativeQuestionSchema('long_title').superRefine(withRules()),
);
