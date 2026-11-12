import { defineType, nativeQuestionSchema, withRules } from './common.ts';
import { marked } from './validators.ts';

export const definition = defineType(
  'long_vocab',
  '장문 어휘',
  '밑줄 친 (a)~(e) 중에서 문맥상 낱말의 쓰임이 적절하지 않은 것은?',
  3,
  '장문 어휘 유형의 5지 문항을 구조 필드와 함께 작성한다. 정답 검토는 교사가 한다.',
  nativeQuestionSchema('long_vocab').superRefine(withRules(marked('letter', true))),
);
