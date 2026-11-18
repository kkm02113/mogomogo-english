import type { ExamV2 } from '../../lib/domain/exam-v2.ts';
import { registry } from '../../lib/question-types/index.ts';
import { defaultLayoutProfile } from '../../lib/render/defaults.ts';
import type { LayoutProfile } from '../../lib/render/profile.ts';
import { representativeRenderExams } from './render-exams.ts';

const numbers = ['n.', 'n)', '[n]'] as const;
const markers = ['circled', 'paren', 'alpha'] as const;
const marks = ['[n점]', '(n점)', 'none'] as const;
const footers = ['n', 'n/total', '- n -', 'none'] as const;

export function layoutImportFixtures(): { id: string; exam: ExamV2; profile: LayoutProfile }[] {
  const sample = representativeRenderExams().mock28;
  for (const q of sample.questions)
    if (q.typeId !== 'legacy') q.stem = registry[q.typeId].stemTemplate;
  return Array.from({ length: 20 }, (_, index) => {
    const exam = structuredClone(sample);
    exam.settings.paper = index % 2 ? 'B4' : 'A4';
    exam.settings.columns = index >= 15 ? 1 : 2;
    const profile = defaultLayoutProfile(exam.settings, index >= 15 ? 'worksheet' : 'mock');
    profile.page.margin.left = 13 + (index % 5);
    profile.page.margin.right = 14 + (index % 4);
    if (index === 10) {
      profile.page.margin.left = 12;
      profile.page.margin.right = 34;
    }
    if (index === 11) {
      profile.page.margin.left = 34;
      profile.page.margin.right = 12;
    }
    profile.columns.divider.show = index < 10;
    if (profile.columns.divider.show) {
      profile.page.margin.top = 28 + (index % 4);
      profile.page.margin.bottom = 16 + (index % 5);
      profile.columns.divider.widthPt = 0.35 + (index % 3) / 10;
    }
    profile.columns.gapMm = 6 + (index % 5);
    profile.type.body.family = index % 2 ? 'sans' : 'serif';
    profile.type.body.sizePt = 10 + (index % 4) * 0.5;
    profile.type.body.leading = 15 + (index % 5);
    profile.type.number.format = numbers[index % numbers.length];
    profile.choices.marker = markers[(index + 1) % markers.length];
    profile.choices.inlineMaxChars = index % 2 ? 12 : 0;
    profile.points.format = marks[(index + 2) % marks.length];
    profile.footer.pageNumber = footers[index % footers.length];
    profile.boxes = { givenSentence: index % 2 === 0, summary: index % 4 >= 2 };
    profile.groupHeader.boxed = index % 3 === 1;
    return { id: `layout-${String(index + 1).padStart(2, '0')}`, exam, profile };
  });
}
