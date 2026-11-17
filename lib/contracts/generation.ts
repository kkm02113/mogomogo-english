import type { ExamV2, PassageV2 } from '../domain/exam-v2.ts';
import type { Segment } from '../domain/annotations.ts';
import type { LlmUsage } from '../llm/client.ts';
import type { QuestionV2, TypeId } from '../question-types/index.ts';
import type { legacyTypes } from '../question-types/common.ts';

export type GenerationSlot = {
  id: string;
  typeId: TypeId | 'legacy';
  legacyType?: (typeof legacyTypes)[number];
  passageId: string;
  number: number;
  points: 2 | 3;
  groupId?: string;
  groupInstruction?: string;
};
export type GenerationRequest = {
  requestId: string;
  title: string;
  difficulty: ExamV2['difficulty'];
  settings: ExamV2['settings'];
  passages: PassageV2[];
  slots: GenerationSlot[];
};
export type GenerationUnit = { id: string; slots: GenerationSlot[] };
export type BackendResult = { value: unknown; model: string | null; usage: LlmUsage };
export type StyleReference = { documentId: string; page: number | null; excerpt: string };
export type DraftInput = {
  styleReferences?: StyleReference[];
  request: GenerationRequest;
  slots: GenerationSlot[];
  attempt: number;
  avoidChoices: string[];
};
export type SolverInput = {
  requestId: string;
  questionId: string;
  typeId: GenerationSlot['typeId'];
  legacyType?: GenerationSlot['legacyType'];
  stem: string;
  body: Segment[];
  choices: string[];
  attempt: number;
};
export type CritiqueInput = { question: QuestionV2; source: PassageV2 };
export type BackendOptions = { signal?: AbortSignal };
export type GenerationBackend = {
  draft(input: DraftInput, options: BackendOptions): Promise<BackendResult>;
  solve(input: SolverInput, options: BackendOptions): Promise<BackendResult>;
  critique?(input: CritiqueInput, options: BackendOptions): Promise<BackendResult>;
};
export type RegenerateInput = {
  request: GenerationRequest;
  unit: GenerationUnit;
  attempt: number;
  avoidChoices: string[];
};
export type GenerationEvent =
  | { type: 'progress'; completed: number; total: number }
  | { type: 'question'; question: QuestionV2 }
  | { type: 'flag'; questionId: string; reason: string }
  | { type: 'usage'; usage: LlmUsage; model: string | null }
  | { type: 'done'; exam: ExamV2; partial: boolean; failedSlots: string[] }
  | { type: 'error'; message: string };
export type QuestionGenerator = {
  generate(request: GenerationRequest, options: BackendOptions): AsyncIterable<GenerationEvent>;
  regenerate(input: RegenerateInput, options: BackendOptions): AsyncIterable<GenerationEvent>;
};
