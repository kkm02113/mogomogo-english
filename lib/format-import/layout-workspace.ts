import { z } from 'zod';
import { layoutProfileSchema, neutralPrintTextSchema } from '../render/profile.ts';

export const layoutUploadBytes = 3 * 1024 * 1024;
export const layoutUploadBodyBytes = Math.ceil(layoutUploadBytes / 3) * 4 + 512;
export const layoutQuota = 20;
export const headingTemplates = [
  '{제목}',
  '{학원명}  {학년}학년 {과목}  {회차}회',
  '{학원명} {학년}학년 {과목} {회차}회',
  '{학원명}',
  '{과목}',
  '{쪽}',
] as const;

export const confidenceLabels = {
  'page.widthMm': '용지 너비',
  'page.heightMm': '용지 높이',
  'page.margin.top': '위 여백',
  'page.margin.bottom': '아래 여백',
  'page.margin.left': '왼쪽 여백',
  'page.margin.right': '오른쪽 여백',
  'columns.count': '단 수',
  'columns.gapMm': '단 간격',
  'columns.divider.show': '단 구분선',
  'columns.divider.widthPt': '구분선 두께',
  'header.lines': '머리말 구성',
  'header.rule': '머리말 구분선',
  footer: '쪽 번호',
  studentBox: '학생 정보란',
  'type.body.family': '본문 글꼴 계열',
  'type.body.sizePt': '본문 크기',
  'type.body.leading': '본문 줄 간격',
  'type.stem.sizePt': '발문 크기',
  'type.stem.bold': '굵은 발문',
  'type.number.format': '문항 번호 표기',
  'type.number.bold': '굵은 문항 번호',
  'type.number.sizePt': '문항 번호 크기',
  'question.gapMm': '문항 간격',
  'question.keepGroupOnPage': '묶음 문항을 함께 배치',
  'choices.marker': '선택지 표기',
  'choices.inlineMaxChars': '한 줄 선택지 길이',
  'points.format': '배점 표기',
  'groupHeader.boxed': '묶음 안내 상자',
  'gloss.align': '각주 정렬',
  'gloss.sizePt': '각주 크기',
  'boxes.givenSentence': '주어진 문장 상자',
  'boxes.summary': '요약문 상자',
  metrics: '조판 세부 간격',
} as const;

export const savedProfileSchema = layoutProfileSchema.refine(
  (profile) =>
    profile.header.lines.every(({ template }) =>
      headingTemplates.some((allowed) => allowed === template),
    ) && Object.keys(profile.confidence).every((key) => Object.hasOwn(confidenceLabels, key)),
  'UNSUPPORTED_LAYOUT_FIELDS',
);
const name = z
  .string()
  .trim()
  .min(1)
  .refine((value) => [...value].length <= 60)
  .pipe(neutralPrintTextSchema);
export const savedLayoutSchema = z.object({
  id: z.string().uuid(),
  name,
  profile: savedProfileSchema,
});
export const saveLayoutSchema = savedLayoutSchema.extend({ confirmed: z.literal(true) }).strict();
export type SavedLayout = z.infer<typeof savedLayoutSchema>;
export type SaveLayout = z.infer<typeof saveLayoutSchema>;

export const analyzeLayoutSchema = z
  .object({
    file: z
      .string()
      .min(4)
      .max(layoutUploadBodyBytes - 512)
      .base64(),
    paper: z.enum(['A4', 'B4']).optional(),
    rightsConfirmed: z.literal(true),
  })
  .strict();

export type LayoutAnalysis = {
  profile: SavedLayout['profile'];
  originalPreview: string;
  reviewFields: string[];
  notices: string[];
  measured: Record<string, number | boolean | null>;
};
