import { defineType, nativeQuestionSchema, withRules } from './common.ts';
import { insertion } from './validators.ts';

export const definition = defineType(
  'insertion',
  '문장 삽입',
  '글의 흐름으로 보아, 주어진 문장이 들어가기에 가장 적절한 곳은?',
  2,
  '문장 삽입 유형의 5지 문항을 구조 필드와 함께 작성한다. 정답 검토는 교사가 한다.',
  nativeQuestionSchema('insertion').superRefine(withRules(insertion)),
);
