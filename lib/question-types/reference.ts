import { defineType, nativeQuestionSchema, withRules } from './common.ts';
import { marked } from './validators.ts';

export const definition = defineType(
  'reference',
  '지칭 대상',
  '밑줄 친 (a)~(e) 중에서 가리키는 대상이 나머지 넷과 다른 것은?',
  2,
  '지칭 대상 유형의 5지 문항을 구조 필드와 함께 작성한다. 정답 검토는 교사가 한다.',
  nativeQuestionSchema('reference').superRefine(withRules(marked('letter', true))),
);
