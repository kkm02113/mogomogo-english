import { z } from 'zod';
import { defineType, nativeQuestionSchema, withRules } from './common.ts';
import { chartDataSchema } from './visual-data.ts';

export const definition = defineType(
  'chart',
  '도표',
  '다음 도표의 내용과 일치하지 않는 것은?',
  2,
  'Write one data comparison item. Set data.chart to {title, unit, rows: [{label, value}]}, 2–6 rows with distinct labels and finite nonnegative numbers. Use source values when supplied, or create clearly fictional values matching the topic. Return five distinct English statements with no option markers. Exactly one is false according to the chart and its 1–5 position is the answer. Keep segments, given and parts null. Use exact chart title or "Label: number unit" for evidence. Output data only, never SVG or images.',
  nativeQuestionSchema('chart')
    .extend({ data: z.object({ chart: chartDataSchema }).strict() })
    .superRefine(withRules()),
);
