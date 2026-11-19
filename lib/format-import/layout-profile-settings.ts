import type { LayoutValues } from '../calibration/schema.ts';
import { neutralPrintTextSchema, type LayoutProfile } from '../render/profile.ts';
import { mode } from './geometry.ts';
import { alignment, type PageEvidence } from './layout-page-evidence.ts';
import { mostCommon, type questionEvidence } from './layout-question-evidence.ts';

export type ApplyEvidence = <T>(
  key: string,
  observed: T | null | undefined,
  score: number,
  defaultValue: T,
) => T;

export function typeProfileFields(
  question: ReturnType<typeof questionEvidence>,
  aggregate: LayoutValues,
  fallback: LayoutProfile,
  field: ApplyEvidence,
) {
  const bodySize = question.bodySize ?? aggregate.bodySizePt;
  const bodyLeading = question.bodyLeading ?? aggregate.bodyLeadingPt;
  const bodyFamily = question.bodyFamily ?? aggregate.bodyFamilyCode;
  return {
    type: {
      body: {
        family: field(
          'type.body.family',
          bodyFamily ? (bodyFamily === 1 ? 'serif' : 'sans') : null,
          0.83,
          fallback.type.body.family,
        ),
        sizePt: field(
          'type.body.sizePt',
          bodySize,
          question.bodySize ? 0.88 : 0.66,
          fallback.type.body.sizePt,
        ),
        leading: field(
          'type.body.leading',
          bodyLeading,
          question.bodyLeading ? 0.86 : 0.65,
          fallback.type.body.leading,
        ),
      },
      stem: {
        sizePt: field('type.stem.sizePt', question.stemSize, 0.86, fallback.type.stem.sizePt),
        bold: field(
          'type.stem.bold',
          question.stemWeight === null ? null : !!question.stemWeight,
          0.8,
          fallback.type.stem.bold,
        ),
      },
      number: {
        format: field(
          'type.number.format',
          question.numberFormat,
          0.9,
          fallback.type.number.format,
        ),
        sizePt: field('type.number.sizePt', question.numberSize, 0.86, fallback.type.number.sizePt),
        bold: field(
          'type.number.bold',
          question.numberWeight === null ? null : !!question.numberWeight,
          0.8,
          fallback.type.number.bold,
        ),
      },
    },
    choices: {
      marker: field('choices.marker', question.choiceMarker, 0.93, fallback.choices.marker),
      inlineMaxChars: field(
        'choices.inlineMaxChars',
        question.choiceInline === false ? 0 : null,
        0.82,
        fallback.choices.inlineMaxChars,
      ),
    },
    points: {
      ...fallback.points,
      format: field(
        'points.format',
        question.pointFormat,
        question.questions >= 2 ? 0.9 : 0.65,
        fallback.points.format,
      ),
    },
    groupHeader: {
      boxed: field('groupHeader.boxed', question.groupBox, 0.87, fallback.groupHeader.boxed),
    },
    boxes: {
      givenSentence: field(
        'boxes.givenSentence',
        question.givenBox,
        0.8,
        fallback.boxes.givenSentence,
      ),
      summary: field('boxes.summary', question.summaryBox, 0.8, fallback.boxes.summary),
    },
    gloss: {
      align: field(
        'gloss.align',
        aggregate.glossRightAlignedRate === null
          ? null
          : aggregate.glossRightAlignedRate >= 0.75
            ? 'right'
            : null,
        0.76,
        fallback.gloss.align,
      ),
      sizePt: field('gloss.sizePt', aggregate.glossSizePt, 0.8, fallback.gloss.sizePt),
    },
  };
}

export function headerStyle(pages: PageEvidence[]) {
  const preferred = pages.find((p) => p.headerLines.length > 0);
  const signature = (p: PageEvidence) =>
    p.headerLines.map((l) => l.text.replace(/\s+/g, ' ')).join('\n');
  const repeatCount = preferred
    ? pages.filter((p) => signature(p) === signature(preferred)).length
    : 0;
  const headers = preferred?.headerLines.slice(0, 8).map((line, i) => ({
    sizePt: line.size,
    align: alignment(line, preferred.page),
    template: i === 0 ? '{제목}' : '{학원명} {학년}학년 {과목} {회차}회',
  }));
  return {
    lines: headers,
    repeated: pages.length > 1 && repeatCount >= Math.ceil(pages.length * 0.6) && repeatCount > 1,
    official: pages.some((p) =>
      p.headerLines.some((l) => !neutralPrintTextSchema.safeParse(l.text).success),
    ),
  };
}

export function footerStyle(pages: PageEvidence[], fallback: LayoutProfile['footer']) {
  const footers = pages.flatMap((p) => (p.footer ? [{ ...p.footer, page: p.page }] : []));
  if (!footers.length) {
    const empty = pages.every(({ page, divider }) => {
      const bottom = divider ? Math.max(divider.y1, divider.y2) : page.height * 0.95;
      return !page.lines.some(
        (line) => line.baseline > bottom + 2 && line.text !== '다음 쪽에 계속',
      );
    });
    return empty && pages.length >= 2 ? { ...fallback, pageNumber: 'none' as const } : null;
  }
  const format = mostCommon(footers.map((item) => item.format))!;
  const matching = footers.filter((item) => item.format === format);
  if (matching.length < Math.ceil(pages.length * 0.6)) return null;
  return {
    pageNumber: format,
    align: mostCommon(matching.map(({ line, page }) => alignment(line, page)))!,
    sizePt: mode(matching.map(({ line }) => line.size))!,
  };
}
