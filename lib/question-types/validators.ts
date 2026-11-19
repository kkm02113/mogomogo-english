import { issue, type CommonQuestion, type Rule } from './common.ts';

export const marked =
  (kind: 'circled' | 'letter' | 'slot', underline = false): Rule =>
  (question, ctx) => {
    // Reference-only bodies are checked after passage resolution in ExamV2.
    if (!question.segments && question.passageId) return;
    const segments = question.segments || [];
    const marks = segments.filter((segment) => segment.mark);
    if (
      marks.length !== 5 ||
      marks.some((segment) => segment.mark?.kind !== kind) ||
      new Set(marks.map((segment) => segment.mark?.index)).size !== 5 ||
      (underline &&
        (marks.some((segment) => segment.style !== 'underline') ||
          segments.filter((s) => s.style === 'underline').length !== 5))
    )
      issue(ctx, 'INVALID_MARKS', ['segments']);
  };
export const underlined: Rule = (question, ctx) => {
  if (!question.segments && question.passageId) return;
  if ((question.segments || []).filter((segment) => segment.style === 'underline').length !== 1)
    issue(ctx, 'EXPECTED_ONE_UNDERLINE', ['segments']);
};
export const blank: Rule = (question, ctx) => {
  if (!question.segments && question.passageId) return;
  if ((question.segments || []).filter((segment) => segment.style === 'blank').length !== 1)
    issue(ctx, 'EXPECTED_ONE_BLANK', ['segments']);
};
export const insertion: Rule = (question, ctx) => {
  marked('slot')(question, ctx);
  if (!question.given?.trim()) issue(ctx, 'MISSING_GIVEN', ['given']);
};
export const moodChange: Rule = (question, ctx) => {
  if (question.choices.some((choice) => !/^\S[^→]*→[^→]*\S$/.test(choice.trim())))
    issue(ctx, 'EXPECTED_MOOD_PAIR', ['choices']);
};
function permutation(choice: string, labels: string[]) {
  const parts = choice.replace(/[()\s]/g, '').split(/[-–—]/);
  return parts.length === labels.length &&
    new Set(parts).size === labels.length &&
    parts.every((label) => labels.includes(label))
    ? parts.join('')
    : null;
}
export const order =
  (long = false): Rule =>
  (question, ctx) => {
    const labels = long ? ['A', 'B', 'C', 'D'] : ['A', 'B', 'C'];
    if (
      !question.parts ||
      question.parts.length !== labels.length ||
      labels.some((label, index) => question.parts?.[index].label !== label)
    )
      issue(ctx, 'INVALID_PARTS', ['parts']);
    if (!long && !question.given?.trim()) issue(ctx, 'MISSING_GIVEN', ['given']);
    const permutations = question.choices.map((choice) =>
      permutation(choice, long ? ['B', 'C', 'D'] : labels),
    );
    if (permutations.some((value) => value === null) || new Set(permutations).size !== 5)
      issue(ctx, 'INVALID_PERMUTATIONS', ['choices']);
  };
export const summary: Rule = (question: CommonQuestion, ctx) => {
  const summary = question.data && 'summary' in question.data ? question.data.summary : [];
  const blanks = summary.filter((segment) => segment.style === 'blank');
  const marks = summary.filter((segment) => segment.mark);
  if (
    blanks.length !== 2 ||
    marks.length !== 2 ||
    blanks.some((segment) => segment.mark?.kind !== 'letter') ||
    [...blanks.map((segment) => segment.mark?.index)].sort().join(',') !== '1,2'
  )
    issue(ctx, 'INVALID_SUMMARY', ['data']);
  if (question.choices.some((choice) => !/^\(A\)\s*\S[\s\S]*\s+\(B\)\s*\S[\s\S]*$/.test(choice)))
    issue(ctx, 'EXPECTED_SUMMARY_PAIR', ['choices']);
};
