import { verificationNeedsReview } from './verification.ts';
import { validQuestion, type Exam, type Question } from '../exam.ts';
import { modifiedQuestionIds } from './warnings.ts';
import type { ReviewPrefs } from './state.ts';

export const passageKey = (question: Question) =>
  question.sourceV2?.question.passageId || question.id;
export { verificationNeedsReview as needsVerification } from './verification.ts';

export function reviewTypeKey(question: Question) {
  const source = question.sourceV2?.question;
  if (source?.typeId === 'legacy' && source.assessment)
    return source.assessment.kind === 'short' ? 'short-answer' : 'written-response';
  return question.type;
}

export function filterQuestions(exam: Exam, prefs: ReviewPrefs): Question[] {
  const warned = new Set(
    (exam.qualityWarnings || []).filter((w) => !w.acknowledgedAt).map((w) => w.questionId),
  );
  const modified = new Set(modifiedQuestionIds(exam, prefs.modifiedIds));
  return exam.questions.filter(
    (q) =>
      (prefs.type === 'all' || reviewTypeKey(q) === prefs.type) &&
      (prefs.passageId === 'all' || passageKey(q) === prefs.passageId) &&
      (prefs.status === 'all' ||
        (prefs.status === 'unreviewed' && (!q.reviewed || !validQuestion(q))) ||
        (prefs.status === 'warnings' && warned.has(q.id)) ||
        (prefs.status === 'verification' &&
          (verificationNeedsReview(q, exam) || (modified.has(q.id) && !q.reviewed))) ||
        (prefs.status === 'modified' && modified.has(q.id))),
  );
}

export function reviewStats(exam: Exam, modifiedIds: string[] = []) {
  const modified = new Set(modifiedQuestionIds(exam, modifiedIds));
  const answers = [0, 0, 0, 0, 0];
  let writing = 0;
  for (const q of exam.questions) {
    if (!q.choices.length) writing++;
    else if (/^[1-5]$/.test(q.answer)) answers[Number(q.answer) - 1]++;
  }
  return {
    total: exam.questions.length,
    reviewed: exam.questions.filter((q) => q.reviewed && validQuestion(q)).length,
    warnings: (exam.qualityWarnings || []).filter((w) => !w.acknowledgedAt).length,
    verification: exam.questions.filter(
      (q) => verificationNeedsReview(q, exam) || (modified.has(q.id) && !q.reviewed),
    ).length,
    answers,
    writing,
  };
}

export function nextQuestionId(
  exam: Exam,
  ids: string[],
  currentId: string,
  direction: 1 | -1,
): string | null {
  const allowed = new Set(ids);
  const ordered = exam.questions.map((q) => q.id);
  const current = ordered.indexOf(currentId);
  const candidates = ordered.filter((id) => id !== currentId && allowed.has(id));
  if (direction === -1) candidates.reverse();
  return (
    candidates.find((id) => direction * (ordered.indexOf(id) - current) > 0) ||
    candidates[0] ||
    null
  );
}

export function eligibleReviewIds(exam: Exam, ids: string[], modifiedIds: string[] = []): string[] {
  const allowed = new Set(ids);
  const warned = new Set((exam.qualityWarnings || []).map((w) => w.questionId));
  return exam.questions
    .filter(
      (q) =>
        allowed.has(q.id) &&
        !q.reviewed &&
        !modifiedIds.includes(q.id) &&
        validQuestion(q) &&
        !warned.has(q.id) &&
        !verificationNeedsReview(q, exam),
    )
    .map((q) => q.id);
}

export function highlightEvidence(
  text: string,
  evidence: string,
): { text: string; marked: boolean }[] {
  const ranges = evidence
    .split(/\n+/)
    .map((quote) => quote.trim())
    .filter(Boolean)
    .flatMap((quote) => {
      const start = text.indexOf(quote);
      return start < 0 ? [] : [{ start, end: start + quote.length }];
    })
    .sort((a, b) => a.start - b.start || b.end - a.end);
  const merged: typeof ranges = [];
  for (const range of ranges) {
    const previous = merged.at(-1);
    if (previous && range.start <= previous.end) previous.end = Math.max(previous.end, range.end);
    else merged.push({ ...range });
  }
  const spans: { text: string; marked: boolean }[] = [];
  let cursor = 0;
  for (const range of merged) {
    if (range.start > cursor) spans.push({ text: text.slice(cursor, range.start), marked: false });
    spans.push({ text: text.slice(range.start, range.end), marked: true });
    cursor = range.end;
  }
  if (cursor < text.length || !spans.length)
    spans.push({ text: text.slice(cursor), marked: false });
  return spans;
}
