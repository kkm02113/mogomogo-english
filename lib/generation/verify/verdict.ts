import { solverVoteSchema } from '../../domain/metadata.ts';

export type ChoiceVote = { kind: 'choice'; chosen: number | null; validOptions: number[] };
export type Verdict = 'pass' | 'review' | 'fail';
export function choiceVerdict(key: number, votes: readonly (ChoiceVote | null)[]): Verdict {
  if (!Number.isInteger(key) || key < 1 || key > 5 || votes.length !== 3) return 'review';
  if (
    votes.some((vote) => {
      const result = solverVoteSchema.safeParse(vote);
      return (
        !result.success ||
        result.data.kind !== 'choice' ||
        result.data.chosen === null ||
        !result.data.validOptions.includes(result.data.chosen)
      );
    })
  )
    return 'review';
  const valid = votes as ChoiceVote[];
  if (
    valid.every(
      (vote) =>
        vote.chosen === key && vote.validOptions.length === 1 && vote.validOptions[0] === key,
    )
  )
    return 'pass';
  for (let choice = 1; choice <= 5; choice++) {
    if (
      choice !== key &&
      valid.filter((vote) => vote.chosen === choice && !vote.validOptions.includes(key)).length >= 2
    )
      return 'fail';
  }
  return 'review';
}
