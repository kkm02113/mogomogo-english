import type { SolverInput } from '../lib/contracts/generation.ts';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { choiceVerdict } from '../lib/generation/verify/verdict.ts';
import { normalizeBrackets, bracketVerdict } from '../lib/generation/verify/brackets.ts';

const vote = (chosen: number, validOptions = [chosen]) => ({
  kind: 'choice' as const,
  chosen,
  validOptions,
});
test('rev1 choice verdict cases and malformed precedence', () => {
  const cases = [
    [[vote(3), vote(3), vote(3)], 'pass'],
    [[vote(3), vote(3, [3, 5]), vote(3)], 'review'],
    [[vote(3), vote(3), vote(1)], 'review'],
    [[vote(1), vote(1), vote(1)], 'fail'],
    [[vote(1), vote(1), vote(3)], 'fail'],
    [[vote(1, [1, 3]), vote(1, [1, 3]), vote(3)], 'review'],
    [[vote(1), vote(2), vote(4)], 'review'],
    [[vote(1), vote(1), null], 'review'],
    [[vote(1), vote(1), vote(3, [2])], 'review'],
  ] as const;
  for (const [votes, expected] of cases) assert.equal(choiceVerdict(3, votes), expected);
});
test('bracket spans preserve punctuation and compare exact source', () => {
  const source = 'A cat, a cat.';
  const key = normalizeBrackets('(A cat), a cat.', source);
  assert.equal(
    bracketVerdict(key, [normalizeBrackets('[a CAT], a cat.', source), key, key]),
    'pass',
  );
  assert.equal(
    bracketVerdict(key, [normalizeBrackets('A cat, (a cat).', source), key, key]),
    'review',
  );
  assert.equal(normalizeBrackets('(A dog), a cat.', source).sentenceIntact, false);
  assert.deepEqual(normalizeBrackets('(A cat,) a cat.', source).spans, [[0, 3]]);
});

import { verifyQuestion } from '../lib/generation/verify/index.ts';
import { syntheticQuestion } from '../lib/generation/mock/fixtures.ts';
import {
  balanceAnswers,
  findEvidenceOverlap,
  assessDifficulty,
} from '../lib/generation/postprocess/index.ts';
const usage = { promptTokens: 0, completionTokens: 0, totalTokens: 0, costUsd: 0 };
const question = syntheticQuestion({
  id: 'q',
  typeId: 'legacy',
  legacyType: 'topic',
  passageId: 'p',
  number: 1,
  points: 2,
});
const source = { id: 'p', segments: [{ text: 'A synthetic source.' }] };
test('solver receives only allowed fields and maps permuted answers', async () => {
  const inputs: unknown[] = [];
  const backend = {
    draft: async () => ({ value: null, model: null, usage }),
    solve: async (input: SolverInput) => {
      inputs.push(input);
      const chosen = input.choices.indexOf(question.choices[Number(question.answer) - 1]) + 1;
      return {
        value: { kind: 'choice', chosen, validOptions: [chosen] },
        model: 'anthropic/solver',
        usage,
      };
    },
  };
  const result = await verifyQuestion({
    question: { ...question, extraSecret: 'secret' } as unknown as typeof question,
    source,
    requestId: 'r',
    draftModel: 'openai/model',
    backend,
  });
  assert.equal(result.verdict, 'pass');
  assert.equal(inputs.length, 3);
  assert.ok(!JSON.stringify(inputs).includes('secret'));
  assert.ok(!JSON.stringify(inputs).includes(question.explanation));
  assert.ok(result.votes.every((v) => v.kind === 'choice' && v.chosen === Number(question.answer)));
  const uncertain = await verifyQuestion({
    question,
    source,
    requestId: 'r',
    draftModel: null,
    backend,
  });
  assert.equal(uncertain.verdict, 'review');
});
test('overlap includes normalized containment; metrics preserve unknown vocabulary', () => {
  const q2 = { ...question, id: 'q2', evidence: [{ quote: 'synthetic SOURCE' }] };
  const q1 = { ...question, evidence: [{ quote: 'A synthetic source.' }] };
  assert.equal(findEvidenceOverlap([q1, q2]).length, 1);
  assert.equal(assessDifficulty(q1, source, '보통').metrics.outsideBasicVocabularyRatio, null);
});
test('balancing moves plain choices while retaining answers and evidence', () => {
  const questions = Array.from({ length: 5 }, (_, i) => ({ ...question, id: `q${i}` }));
  const result = balanceAnswers(questions);
  assert.equal(new Set(result.questions.map((q) => Number(q.answer))).size, 5);
  for (const q of result.questions) {
    assert.equal(q.choices[Number(q.answer) - 1], question.choices[Number(question.answer) - 1]);
    assert.deepEqual(q.evidence, question.evidence);
  }
});
import { writingWordCountVerdict } from '../lib/generation/verify/writing.ts';
test('writing count rules do not replace semantic review', async () => {
  assert.equal(writingWordCountVerdict('5~7단어로 쓰세요', 'One two three.'), 'fail');
  assert.equal(writingWordCountVerdict('3단어 이상 쓰세요', 'One two three.'), 'pass');
  assert.equal(writingWordCountVerdict('쓰세요', 'One two three.'), 'review');
});
test('linked markers stay fixed and get a warning', () => {
  const linked = {
    ...question,
    segments: [{ text: 'word', mark: { kind: 'circled' as const, index: 1 } }],
  };
  const result = balanceAnswers([linked]);
  assert.deepEqual(result.questions[0].choices, linked.choices);
  assert.equal(result.warnings.length, 1);
});
test('failed solver or same family forces review', async () => {
  const failing = {
    draft: async () => ({ value: null, model: null, usage }),
    solve: async () => {
      throw new Error('offline');
    },
  };
  assert.equal(
    (
      await verifyQuestion({
        question,
        source,
        requestId: 'r',
        draftModel: 'openai/model',
        backend: failing,
      })
    ).verdict,
    'review',
  );
  const same = {
    ...failing,
    solve: async () => ({
      value: { kind: 'choice', chosen: 1, validOptions: [1] },
      model: 'openai/other',
      usage,
    }),
  };
  assert.equal(
    (
      await verifyQuestion({
        question,
        source,
        requestId: 'r',
        draftModel: 'openai/model',
        backend: same,
      })
    ).verdict,
    'review',
  );
});

test('overlap respects token boundaries and count ranges include endpoints', () => {
  const a = { ...question, evidence: [{ quote: 'cat' }] };
  const b = { ...question, id: 'other', evidence: [{ quote: 'cater' }] };
  assert.equal(findEvidenceOverlap([a, b]).length, 0);
  assert.equal(writingWordCountVerdict('3~4단어로 쓰세요', 'One two three.'), 'pass');
  assert.equal(writingWordCountVerdict('3~4단어로 쓰세요', 'One two three four five.'), 'fail');
});
test('numbered explanation prevents unsafe redistribution', () => {
  const item = { ...question, explanation: '정답은 1이다. 2026년 자료다.' };
  const result = balanceAnswers([item]);
  assert.equal(result.questions[0].explanation, item.explanation);
  assert.equal(result.warnings.length, 1);
});
