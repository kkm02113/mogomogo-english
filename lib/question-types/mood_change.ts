import { defineType, nativeQuestionSchema, withRules } from './common.ts';
import { moodChange } from './validators.ts';

export const definition = defineType(
  'mood_change',
  '심경 변화',
  '다음 글에 드러난 {인물}의 심경 변화로 가장 적절한 것은?',
  2,
  '심경 변화 유형의 5지 문항을 구조 필드와 함께 작성한다. 정답 검토는 교사가 한다.',
  nativeQuestionSchema('mood_change').superRefine(withRules(moodChange)),
);
