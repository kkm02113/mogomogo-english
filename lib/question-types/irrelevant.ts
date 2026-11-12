import { defineType, nativeQuestionSchema, withRules } from './common.ts';
import { marked } from './validators.ts';

export const definition = defineType(
  'irrelevant',
  '무관 문장',
  '다음 글에서 전체 흐름과 관계 없는 문장은?',
  2,
  '무관 문장 유형의 5지 문항을 구조 필드와 함께 작성한다. 정답 검토는 교사가 한다.',
  nativeQuestionSchema('irrelevant').superRefine(withRules(marked('circled'))),
);
