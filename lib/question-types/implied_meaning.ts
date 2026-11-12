import { defineType, nativeQuestionSchema, withRules } from './common.ts';
import { underlined } from './validators.ts';

export const definition = defineType(
  'implied_meaning',
  '함축 의미',
  '밑줄 친 {어구}가 다음 글에서 의미하는 바로 가장 적절한 것은?',
  3,
  '함축 의미 유형의 5지 문항을 구조 필드와 함께 작성한다. 정답 검토는 교사가 한다.',
  nativeQuestionSchema('implied_meaning').superRefine(withRules(underlined)),
);
