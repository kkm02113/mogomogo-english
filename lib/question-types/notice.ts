import { z } from 'zod';
import { defineType, nativeQuestionSchema, withRules } from './common.ts';
import { noticeDataSchema } from './visual-data.ts';

const data = z.object({ notice: noticeDataSchema }).strict();
const prompt =
  'Set data.notice to {title, items: [{label, value}]}, with 2–6 distinct fields using supplied facts or fictional event details matching the topic. Write five distinct Korean statements with no option markers. Return the indicated statement’s 1–5 position as the answer. Keep segments, given and parts null. Quote the notice title or an exact "Label: value" line as evidence.';

export const mismatch = defineType(
  'notice_mismatch',
  '안내문 불일치',
  '{행사}에 관한 다음 안내문의 내용과 일치하지 않는 것은?',
  2,
  `${prompt} Exactly one statement is false according to the notice. Select that false statement.`,
  nativeQuestionSchema('notice_mismatch').extend({ data }).superRefine(withRules()),
);

export const match = defineType(
  'notice_match',
  '안내문 일치',
  '{행사}에 관한 다음 안내문의 내용과 일치하는 것은?',
  2,
  `${prompt} Exactly one statement is true according to the notice. Select that true statement.`,
  nativeQuestionSchema('notice_match').extend({ data }).superRefine(withRules()),
);
