import { defineType, nativeQuestionSchema, withRules } from './common.ts';

export const definition = defineType(
  'content_mismatch',
  '내용 불일치',
  '{대상}에 관한 다음 글의 내용과 일치하지 않는 것은?',
  2,
  '내용 불일치 유형의 5지 문항을 구조 필드와 함께 작성한다. 정답 검토는 교사가 한다.',
  nativeQuestionSchema('content_mismatch').superRefine(withRules()),
);
