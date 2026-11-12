import { defineType, nativeQuestionSchema, withRules } from './common.ts';

export const definition = defineType(
  'long_content_mismatch',
  '장문 내용 불일치',
  '윗글에 관한 내용으로 적절하지 않은 것은?',
  2,
  '장문 내용 불일치 유형의 5지 문항을 구조 필드와 함께 작성한다. 정답 검토는 교사가 한다.',
  nativeQuestionSchema('long_content_mismatch').superRefine(withRules()),
);
