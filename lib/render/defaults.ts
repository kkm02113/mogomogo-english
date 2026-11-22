import type { ExamV2 } from '../domain/exam-v2.ts';
import { schoolPhotoModel } from '../school/photo-questions.ts';
import { layoutProfileSchema, type LayoutProfile } from './profile.ts';

export function defaultExamLayoutProfile({
  settings,
  generation,
}: Pick<ExamV2, 'settings' | 'generation'>) {
  return defaultLayoutProfile(
    settings,
    generation?.model === schoolPhotoModel ? 'worksheet' : 'mock',
  );
}

export function defaultLayoutProfile(
  settings: ExamV2['settings'],
  family: LayoutProfile['family'] = 'mock',
): LayoutProfile {
  return layoutProfileSchema.parse({
    version: 1,
    family,
    page: {
      widthMm: settings.paper === 'B4' ? 257 : 210,
      heightMm: settings.paper === 'B4' ? 364 : 297,
      margin: { top: 28, bottom: 18, left: 15, right: 15 },
    },
    columns: { count: settings.columns, gapMm: 8, divider: { show: true, widthPt: 0.36 } },
    header: {
      lines: [
        { align: 'center', template: '{제목}', sizePt: 20 },
        { align: 'center', template: '{학원명}  {학년}학년 {과목}  {회차}회', sizePt: 11.5 },
      ],
      rule: true,
    },
    footer: { pageNumber: 'n/total', align: 'center', sizePt: 9 },
    studentBox: { show: true, fields: ['class', 'number', 'name'] },
    type: {
      body: { family: 'serif', sizePt: 11.5, leading: 17.16 },
      stem: { sizePt: 11.5, bold: true },
      number: { format: 'n.', bold: true, sizePt: 14 },
    },
    question: { gapMm: 6, keepGroupOnPage: true },
    choices: { marker: 'circled', inlineMaxChars: 12 },
    points: { format: settings.showPoints ? '[n점]' : 'none', position: 'stem-end' },
    groupHeader: { boxed: false },
    gloss: { align: 'right', sizePt: 10 },
    boxes: { givenSentence: true, summary: true },
    // No uploaded source has been analyzed. Do not manufacture measurement confidence.
    confidence: {},
    source: { kind: 'text-pdf', pages: 0, analyzedAt: '1970-01-01T00:00:00.000Z' },
  });
}
