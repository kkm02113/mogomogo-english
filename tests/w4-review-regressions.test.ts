import { test } from 'node:test';
import assert from 'node:assert/strict';
import { syntheticQuestion } from '../lib/generation/mock/fixtures.ts';
import type { GenerationSlot, SolverInput } from '../lib/contracts/generation.ts';
import { verifyQuestion } from '../lib/generation/verify/index.ts';
import { writingWordCountVerdict } from '../lib/generation/verify/writing.ts';
import {
  assessDifficulty,
  balanceAnswers,
  findEvidenceOverlap,
} from '../lib/generation/postprocess/index.ts';

const slot = (typeId: GenerationSlot['typeId']): GenerationSlot => ({
  id: 'q',
  typeId,
  passageId: 'p',
  number: 1,
  points: 2,
});
const source = { id: 'p', segments: [{ text: 'A source passage.' }] };
const usage = { promptTokens: 0, completionTokens: 0, totalTokens: 0, costUsd: 0 };
async function inputsFor(
  q: ReturnType<typeof syntheticQuestion>,
  passage = source,
  draftModel = 'openai/model',
  solverModel = 'anthropic/model',
) {
  const inputs: SolverInput[] = [];
  const backend = {
    draft: async () => ({ value: null, model: null, usage }),
    solve: async (input: SolverInput) => {
      inputs.push(input);
      const chosen = input.choices.indexOf(q.choices[0]) + 1;
      return {
        value: { kind: 'choice', chosen, validOptions: [chosen] },
        model: solverModel,
        usage,
      };
    },
  };
  const result = await verifyQuestion({
    question: q,
    source: passage,
    requestId: 'r',
    draftModel,
    backend,
  });
  return { inputs, result };
}
test('independent solver sees structured order, insertion and summary content', async () => {
  for (const type of ['order', 'long_order', 'insertion', 'summary'] as const) {
    const q = syntheticQuestion(slot(type));
    const { inputs } = await inputsFor(q);
    const body = JSON.stringify(inputs[0].body);
    if (q.given) assert.ok(body.includes(q.given));
    for (const part of q.parts ?? []) assert.ok(body.includes(part.segments[0].text));
    if (q.data) assert.ok(body.includes('Teams '));
    assert.ok(!body.includes(q.explanation));
  }
  const order = syntheticQuestion(slot('order'));
  assert.equal(assessDifficulty(order, source, '보통').metrics.wordCount, 10);
});
test('references in stem, local body and inherited body prevent solver and balancing permutations', async () => {
  const base = syntheticQuestion({ ...slot('legacy'), legacyType: 'topic' });
  for (const q of [
    { ...base, stem: '1번을 고르세요' },
    { ...base, segments: [{ text: 'The option 1 is shown.' }] },
    { ...base, segments: undefined },
  ]) {
    const inherited = { id: 'p', segments: [{ text: 'See option 1.' }] };
    const { inputs } = await inputsFor(q, inherited);
    assert.deepEqual(inputs[1].choices, q.choices);
    assert.equal(balanceAnswers([q], [inherited]).warnings.length, 1);
  }
});
test('all compound writing bounds and endpoints are applied', () => {
  const stem = '3단어 이상 5단어 이하로 쓰세요';
  for (const [answer, verdict] of [
    ['one two', 'fail'],
    ['one two three', 'pass'],
    ['one two three four five', 'pass'],
    ['one two three four five six', 'fail'],
  ] as const)
    assert.equal(writingWordCountVerdict(stem, answer), verdict);
});
test('legacy and native calibration uses matching type and unmatched is explicit', () => {
  const native = syntheticQuestion(slot('topic'));
  const legacy = syntheticQuestion({ ...slot('legacy'), legacyType: 'topic' });
  assert.ok(
    assessDifficulty(native, source, '보통').warnings.some((s) => s.startsWith('wordCount')),
  );
  assert.ok(
    assessDifficulty(legacy, source, '보통').warnings.some((s) => s.startsWith('wordCount')),
  );
  const unmatched = syntheticQuestion({ ...slot('legacy'), legacyType: 'writing' });
  assert.equal(assessDifficulty(unmatched, source, '보통').calibrationAvailable, false);
});
test('explanation references and stored votes are remapped while dates and evidence survive', () => {
  const q = syntheticQuestion({ ...slot('legacy'), legacyType: 'topic' });
  const items = Array.from({ length: 5 }, (_, i) => ({
    ...q,
    id: `q${i}`,
    explanation: '정답은 ①입니다. 2026년 11월 자료.',
    verification: {
      verdict: 'pass' as const,
      agreed: true,
      reasons: [],
      votes: [{ kind: 'choice' as const, chosen: 1, validOptions: [1] }],
    },
  }));
  const result = balanceAnswers(items);
  assert.equal(new Set(result.questions.map((x) => x.answer)).size, 5);
  for (const item of result.questions) {
    const n = Number(item.answer);
    assert.ok(item.explanation.includes('①②③④⑤'[n - 1]));
    assert.ok(item.explanation.includes('2026년 11월'));
    assert.deepEqual(item.evidence, q.evidence);
    assert.equal(
      item.verification?.votes[0].kind === 'choice' && item.verification.votes[0].chosen,
      n,
    );
  }
});
test('evidence partial intersections use half-open offsets and same body', () => {
  const q = syntheticQuestion({ ...slot('legacy'), legacyType: 'topic' });
  const a = {
    ...q,
    segments: [{ text: 'Alpha beta gamma delta.' }],
    evidence: [{ quote: 'Alpha beta gamma', start: 0, end: 16 }],
  };
  const b = { ...a, id: 'b', evidence: [{ quote: 'beta gamma delta', start: 6, end: 22 }] };
  assert.equal(findEvidenceOverlap([a, b]).length, 1);
  assert.equal(
    findEvidenceOverlap([a, { ...b, evidence: [{ quote: ' delta', start: 16, end: 22 }] }]).length,
    0,
  );
  assert.equal(
    findEvidenceOverlap([a, { ...b, segments: [{ text: 'Different beta gamma delta.' }] }]).length,
    0,
  );
});
test('recognized same model family and unknown model both review', async () => {
  const q = syntheticQuestion({ ...slot('legacy'), legacyType: 'topic' });
  assert.equal(
    (await inputsFor(q, source, 'openai/model', 'openai/other')).result.verdict,
    'review',
  );
  assert.equal(
    (await inputsFor(q, source, 'unknown/model', 'anthropic/model')).result.verdict,
    'review',
  );
});

test('native and legacy topic calibration includes lower boundary and flags outside', () => {
  for (const q of [
    syntheticQuestion(slot('topic')),
    syntheticQuestion({ ...slot('legacy'), legacyType: 'topic' }),
  ]) {
    const withWords = (count: number) => ({
      ...q,
      segments: [{ text: Array(count).fill('word').join(' ') }],
    });
    assert.ok(
      assessDifficulty(withWords(130), source, '보통').warnings.some((w) =>
        w.startsWith('wordCount'),
      ),
    );
    assert.ok(
      !assessDifficulty(withWords(131), source, '보통').warnings.some((w) =>
        w.startsWith('wordCount'),
      ),
    );
    assert.ok(
      !assessDifficulty(withWords(145), source, '보통').warnings.some((w) =>
        w.startsWith('wordCount'),
      ),
    );
    assert.ok(
      assessDifficulty(withWords(146), source, '보통').warnings.some((w) =>
        w.startsWith('wordCount'),
      ),
    );
  }
});

test('unqualified answer and choice references stay fixed with warnings without freezing dates', () => {
  const q = syntheticQuestion({ ...slot('legacy'), legacyType: 'topic' });
  for (const explanation of ['정답 1', '선택지 1', '보기 1', 'answer 1', 'choice 1']) {
    const items = Array.from({ length: 5 }, (_, i) => ({ ...q, id: `amb${i}`, explanation }));
    const result = balanceAnswers(items);
    assert.deepEqual(
      result.questions.map((item) => item.answer),
      ['1', '1', '1', '1', '1'],
    );
    assert.equal(result.warnings.length, 5);
  }
  const dates = Array.from({ length: 5 }, (_, i) => ({
    ...q,
    id: `date${i}`,
    explanation: '2026년 3월 1일 자료.',
  }));
  assert.equal(new Set(balanceAnswers(dates).questions.map((item) => item.answer)).size, 5);
});
test('local and inherited evidence compares resolved bodies and falls back to quotes when unknown', () => {
  const q = syntheticQuestion({ ...slot('legacy'), legacyType: 'topic' });
  const text = 'Alpha beta gamma delta.';
  const passage = { id: 'p', segments: [{ text }] };
  const local = {
    ...q,
    segments: [{ text }],
    evidence: [{ quote: 'Alpha beta gamma', start: 0, end: 16 }],
  };
  const inherited = {
    ...q,
    id: 'other',
    segments: undefined,
    evidence: [{ quote: 'beta gamma delta', start: 6, end: 22 }],
  };
  assert.equal(findEvidenceOverlap([local, inherited], [passage]).length, 1);
  const adjacent = { ...inherited, evidence: [{ quote: ' delta', start: 16, end: 22 }] };
  assert.equal(findEvidenceOverlap([local, adjacent], [passage]).length, 0);
  const other = { id: 'p', segments: [{ text: 'A different body.' }] };
  assert.equal(findEvidenceOverlap([local, inherited], [other]).length, 0);
  const sameQuote = { ...inherited, evidence: [{ quote: 'Alpha beta' }] };
  assert.equal(findEvidenceOverlap([local, sameQuote]).length, 1);
  const unknownSpans = {
    ...inherited,
    evidence: [{ quote: 'beta gamma delta', start: 6, end: 22 }],
  };
  assert.equal(findEvidenceOverlap([local, unknownSpans]).length, 0);
});
