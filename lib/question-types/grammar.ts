import { defineType, nativeQuestionSchema, withRules } from './common.ts';
import { marked } from './validators.ts';

export const definition = defineType(
  'grammar',
  '어법',
  '다음 글의 밑줄 친 부분 중, 어법상 틀린 것은?',
  2,
  '어법 유형의 5지 문항을 구조 필드와 함께 작성한다. 정답 검토는 교사가 한다.',
  nativeQuestionSchema('grammar').superRefine(withRules(marked('circled', true))),
);
