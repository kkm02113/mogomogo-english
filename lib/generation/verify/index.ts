import type { GenerationBackend, SolverInput } from '../../contracts/generation.ts';
import type { PassageV2 } from '../../domain/exam-v2.ts';
import type { QuestionV2 } from '../../question-types/index.ts';
import { solverVoteSchema, type verificationSchema } from '../../domain/metadata.ts';
import type { z } from 'zod';
import { choiceVerdict, type ChoiceVote } from './verdict.ts';
import { writingWordCountVerdict } from './writing.ts';
import { normalizeBrackets, bracketVerdict, type BracketVote } from './brackets.ts';

export type Verification = z.infer<typeof verificationSchema>;
function family(model: string | null): string | null {
  if (!model || !model.includes('/')) return null;
  const [provider, name] = model.toLowerCase().split('/');
  if (!provider || !name) return null;
  if (provider === 'mock') return `mock/${name}`;
  return [
    'openai',
    'anthropic',
    'google',
    'meta-llama',
    'mistralai',
    'deepseek',
    'qwen',
    'x-ai',
    'cohere',
    'amazon',
    'microsoft',
  ].includes(provider)
    ? provider
    : null;
}
export function canPermute(question: QuestionV2): boolean {
  const marked = (question.segments ?? []).some((s) => Boolean(s.mark));
  return (
    !!question.segments &&
    !marked &&
    !question.parts &&
    !question.data &&
    !question.given &&
    !question.choices.some((c) => /[①-⑤]|\([A-Ea-e]\)|\b[1-5]\s*번|\boption\s*[1-5]\b/i.test(c))
  );
}
export async function verifyQuestion({
  question,
  source,
  requestId,
  draftModel,
  backend,
  signal,
}: {
  question: QuestionV2;
  source: PassageV2;
  requestId: string;
  draftModel: string | null;
  backend: GenerationBackend;
  signal?: AbortSignal;
}): Promise<Verification> {
  if (question.typeId === 'legacy' && question.legacyType === 'writing') {
    const rule = writingWordCountVerdict(question.stem, question.answer);
    return {
      verdict: rule === 'fail' ? 'fail' : 'review',
      votes: [],
      agreed: false,
      reasons: [
        rule === 'fail'
          ? '모범답안이 요구 단어 수를 벗어납니다.'
          : '서술형의 의미 검토가 필요합니다.',
      ],
    };
  }
  const isBracket = question.typeId === 'legacy' && question.legacyType === 'bracket';
  const body = (question.segments ?? source.segments).map((s) => ({
    text: s.text,
    ...(s.style ? { style: s.style } : {}),
    ...(s.mark
      ? {
          mark:
            s.mark.kind === 'letter'
              ? {
                  kind: 'letter' as const,
                  index: s.mark.index,
                  ...(s.mark.letterCase ? { letterCase: s.mark.letterCase } : {}),
                }
              : { kind: s.mark.kind, index: s.mark.index },
        }
      : {}),
  }));
  const votes: (ChoiceVote | BracketVote)[] = [];
  let independent = true;
  for (let attempt = 0; attempt < 3; attempt++) {
    if (signal?.aborted) break;
    const rotation = !isBracket && canPermute(question) ? attempt : 0;
    const order = question.choices.map((_, i) => (i + rotation) % question.choices.length);
    const input: SolverInput = {
      requestId,
      questionId: question.id,
      typeId: question.typeId,
      ...(question.typeId === 'legacy' ? { legacyType: question.legacyType } : {}),
      stem: question.stem,
      body,
      choices: order.map((i) => question.choices[i]),
      attempt,
    };
    try {
      const result = await backend.solve(input, { signal });
      const draftFamily = family(draftModel);
      const solverFamily = family(result.model);
      if (!draftFamily || !solverFamily || draftFamily === solverFamily) independent = false;
      if (isBracket) {
        const value = result.value as { kind?: unknown; text?: unknown } | null;
        votes.push(
          value?.kind === 'brackets' && typeof value.text === 'string'
            ? normalizeBrackets(value.text, body.map((s) => s.text).join(''))
            : { kind: 'brackets', spans: null, sentenceIntact: false },
        );
      } else {
        const parsed = solverVoteSchema.safeParse(result.value);
        if (
          !parsed.success ||
          parsed.data.kind !== 'choice' ||
          parsed.data.chosen === null ||
          parsed.data.chosen > order.length ||
          parsed.data.validOptions.some((n) => n > order.length)
        )
          votes.push({ kind: 'choice', chosen: null, validOptions: [] });
        else
          votes.push({
            kind: 'choice',
            chosen: order[parsed.data.chosen - 1] + 1,
            validOptions: parsed.data.validOptions.map((n) => order[n - 1] + 1),
          });
      }
    } catch {
      independent = false;
      votes.push(
        isBracket
          ? { kind: 'brackets', spans: null, sentenceIntact: false }
          : { kind: 'choice', chosen: null, validOptions: [] },
      );
    }
  }
  let verdict = isBracket
    ? bracketVerdict(
        normalizeBrackets(String(question.answer), body.map((s) => s.text).join('')),
        votes as BracketVote[],
      )
    : choiceVerdict(Number(question.answer), votes as ChoiceVote[]);
  if (!independent) verdict = 'review';
  return {
    verdict,
    votes,
    agreed: verdict === 'pass',
    reasons:
      verdict === 'pass'
        ? []
        : [
            !independent
              ? '독립 모델 계열 또는 풀이 결과를 확인할 수 없습니다.'
              : '독립 풀이 결과를 검토해야 합니다.',
          ],
  };
}
