import { z } from 'zod';

const label = (max: number) =>
  z
    .string()
    .trim()
    .min(1)
    .max(max)
    .refine((value) => !/[\r\n\t]/.test(value));

const hasDistinctLabels = (items: { label: string }[]) =>
  new Set(items.map((item) => item.label.toLowerCase().replace(/\s+/g, ' '))).size === items.length;

export const chartDataSchema = z
  .object({
    title: label(100),
    unit: label(20),
    rows: z
      .array(
        z.object({ label: label(36), value: z.number().finite().min(0).max(1_000_000) }).strict(),
      )
      .min(2)
      .max(6)
      .refine(hasDistinctLabels, 'DUPLICATE_CHART_LABELS'),
  })
  .strict();

export const noticeDataSchema = z
  .object({
    title: label(100),
    items: z
      .array(z.object({ label: label(32), value: label(180) }).strict())
      .min(2)
      .max(6)
      .refine(hasDistinctLabels, 'DUPLICATE_NOTICE_LABELS'),
  })
  .strict();

export type ChartData = z.infer<typeof chartDataSchema>;
export type NoticeData = z.infer<typeof noticeDataSchema>;
export type VisualQuestionData = { chart: ChartData } | { notice: NoticeData };

export function isVisualQuestionType(
  typeId: string,
): typeId is 'chart' | 'notice_mismatch' | 'notice_match' {
  return typeId === 'chart' || typeId === 'notice_mismatch' || typeId === 'notice_match';
}

export function visualDataRows(data: VisualQuestionData) {
  if ('chart' in data) {
    const { title, rows, unit } = data.chart;
    return { title, rows: rows.map(({ label, value }) => ({ label, value: `${value} ${unit}` })) };
  }
  return { title: data.notice.title, rows: data.notice.items };
}

export function visualDataText(data: VisualQuestionData) {
  const { title, rows } = visualDataRows(data);
  return [title, ...rows.map(({ label, value }) => `${label}: ${value}`)].join('\n');
}
