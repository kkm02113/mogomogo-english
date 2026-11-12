import {
  questionTypes,
  parseQuestions,
  validQuestion as validLegacyQuestion,
  canExport as canExportLegacy,
  type Question as LegacyQuestion,
  type Exam as LegacyExam,
} from './domain/exam-v1.ts';
import { canExportV2, type ExamV2 } from './domain/exam-v2.ts';
import { toExamV2 } from './domain/legacy.ts';
import { toExamView, readExamDraft, type ExamView } from './domain/exam-view.ts';
import { validQuestionView, type QuestionView } from './domain/question-view.ts';
import { registry, type TypeId } from './question-types/index.ts';

export { questionTypes, parseQuestions, toExamV2, toExamView, readExamDraft };
export type { QuestionType, QualityWarning } from './domain/exam-v1.ts';
export type Exam = ExamView;
export type Question = QuestionView;
export function typeLabel(type: string): string {
  return (
    questionTypes.find((item) => item.id === type)?.label ||
    (Object.hasOwn(registry, type) ? registry[type as TypeId].label : type)
  );
}
export function validQuestion(question: Question): boolean {
  return question?.sourceV2
    ? validQuestionView(question)
    : validLegacyQuestion(question as LegacyQuestion);
}
export function canExport(exam: Exam | ExamV2): boolean {
  if (!exam || typeof exam !== 'object') return false;
  if ('schemaVersion' in exam) return canExportV2(exam);
  if (exam.sourceV2) {
    try {
      return canExportV2(toExamV2(exam));
    } catch {
      return false;
    }
  }
  return canExportLegacy(exam as LegacyExam);
}
