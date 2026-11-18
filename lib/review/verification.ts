import type { Exam, Question } from '../exam.ts';

type Verdict = NonNullable<Question['verification']>;
export function verificationRecords(question: Question, exam?: Exam): Verdict[] {
  const records = [
    ...(question.verification ? [question.verification] : []),
    ...(exam?.verification || [])
      .filter((record) => record.questionId === question.id)
      .map(({ verdict, votes, agreed, reasons }) => ({ verdict, votes, agreed, reasons })),
  ];
  return [...new Map(records.map((record) => [JSON.stringify(record), record])).values()];
}
export function verificationNeedsReview(question: Question, exam?: Exam) {
  return verificationRecords(question, exam).some(
    (record) => record.verdict === 'fail' || record.verdict === 'review',
  );
}
