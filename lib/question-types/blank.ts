import { defineType, nativeQuestionSchema, withRules } from './common.ts';
import { blank } from './validators.ts';

export const definition = defineType(
  'blank',
  '빈칸',
  '다음 빈칸에 들어갈 말로 가장 적절한 것은?',
  2,
  '빈칸 유형의 5지 문항을 구조 필드와 함께 작성한다. 정답 검토는 교사가 한다.',
  nativeQuestionSchema('blank').superRefine(withRules(blank)),
);
