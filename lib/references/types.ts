import type { QuestionType } from '../exam';

export type ReferenceStatus = 'pending' | 'extracted' | 'approved' | 'deleting' | 'failed';
export type ReferenceDocument = {
  id: string;
  userId: string;
  filename: string;
  mime: string;
  size: number;
  storagePath: string;
  grade: number | null;
  questionTypes: QuestionType[];
  status: ReferenceStatus;
  createdAt: string;
  updatedAt: string;
};
export type ReferenceParagraph = { ordinal: number; page: number | null; text: string };
export type ReferenceHit = {
  documentId: string;
  filename: string;
  page: number | null;
  text: string;
};
