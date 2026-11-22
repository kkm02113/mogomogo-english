import type { ChartData, NoticeData } from '../question-types/visual-data.ts';

export type RenderVariant = 'student' | 'answer-key' | 'teacher';
export type RenderRun = {
  text: string;
  underline?: boolean;
  blank?: boolean;
  bold?: boolean;
  break?: 'line' | 'paragraph';
};
type RenderChartData = Omit<ChartData, 'rows'> & {
  rows: (ChartData['rows'][number] & { displayValue: string })[];
};
export type RenderTextRole =
  | 'stem'
  | 'body'
  | 'given'
  | 'summary'
  | 'part'
  | 'choice'
  | 'gloss'
  | 'answer'
  | 'group'
  | 'title'
  | 'teacher';
export type RenderParagraph = {
  runs: RenderRun[];
  number?: number;
  points?: number;
  choiceMarker?: string;
  answerLines?: 1 | 2;
} & (
  | { role: RenderTextRole }
  | { role: 'chart'; data: RenderChartData }
  | { role: 'notice'; data: NoticeData }
);
export type RenderBlock = { id: string; group: boolean; paragraphs: RenderParagraph[] };
export type RenderDocument = {
  title: string;
  school?: true;
  headerValues: {
    academyName: string;
    grade: string;
    subject: string;
    round: string;
    title: string;
  };
  blocks: RenderBlock[];
  answers: { number: number; answer: string }[];
};
