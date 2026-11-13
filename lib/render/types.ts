export type RenderVariant = 'student' | 'answer-key' | 'teacher';
export type RenderRun = {
  text: string;
  underline?: boolean;
  blank?: boolean;
  bold?: boolean;
};
export type RenderParagraph = {
  role:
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
  runs: RenderRun[];
  number?: number;
  points?: number;
};
export type RenderBlock = { id: string; group: boolean; paragraphs: RenderParagraph[] };
export type RenderDocument = {
  title: string;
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
