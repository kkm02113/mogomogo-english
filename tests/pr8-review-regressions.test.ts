import test from 'node:test';
import assert from 'node:assert/strict';
import type { GenerationBackend, GenerationEvent } from '../lib/contracts/generation.ts';
import { canExportV2, examV2Schema } from '../lib/domain/exam-v2.ts';
import { PipelineGenerator } from '../lib/generation/pipeline.ts';
import { MockBackend } from '../lib/generation/mock/backend.ts';
import { syntheticQuestion } from '../lib/generation/mock/fixtures.ts';
import { balanceAnswers } from '../lib/generation/postprocess/index.ts';
import type { QuestionV2 } from '../lib/question-types/index.ts';
import { generationRequest } from './fixtures/generation-request.ts';

const completed = (events: GenerationEvent[]) => {
  const result = events.find((event) => event.type === 'done');
  assert.ok(result, 'valid siblings must produce a reviewable exam');
  return result;
};

test('malformed middle group items retain valid siblings at their original slot IDs', async () => {
  for (const invalid of ['choices', 'null', 'evidence'] as const) {
    const request = generationRequest(3);
    request.slots = request.slots.map((slot) => ({
      ...slot,
      groupId: 'group',
      groupInstruction: '같은 합성 자료를 읽으세요.',
    }));
    const base = new MockBackend();
    const attempts: number[] = [];
    const backend: GenerationBackend = {
      draft: async (input, options) => {
        attempts.push(input.attempt);
        const result = await base.draft(input, options);
        const questions = result.value as QuestionV2[];
        const middle = questions[1];
        return {
          ...result,
          value: [
            questions[0],
            invalid === 'null'
              ? null
              : invalid === 'choices'
                ? { ...middle, choices: [] }
                : { ...middle, evidence: [{ quote: 'Stale quote.', start: 0, end: 12 }] },
            questions[2],
          ],
        };
      },
      solve: base.solve.bind(base),
      critique: base.critique.bind(base),
    };
    const events = await Array.fromAsync(new PipelineGenerator(backend).generate(request));
    const result = completed(events);
    assert.deepEqual(attempts, [0, 1]);
    assert.deepEqual(
      result.exam.questions.map((question) => question.id),
      ['q1', 'q3'],
    );
    assert.deepEqual(result.failedSlots, ['q2']);
    assert.deepEqual(result.exam.groups[0].questionIds, ['q1', 'q3']);
    assert.equal(result.partial, true);
    assert.ok(!events.some((event) => event.type === 'error'));
    assert.ok(events.some((event) => event.type === 'flag' && event.questionId === 'q2'));
    assert.ok(result.exam.questions.every((question) => !question.reviewed));
    assert.ok(result.exam.qualityWarnings?.every((warning) => warning.acknowledgedAt === null));
    assert.equal(examV2Schema.safeParse(result.exam).success, true);
    assert.equal(canExportV2(result.exam), false);
  }
});

test('a repaired middle group slot restores the whole group without shifting identities', async () => {
  const request = generationRequest(3);
  request.slots = request.slots.map((slot) => ({
    ...slot,
    groupId: 'group',
    groupInstruction: '같은 합성 자료를 읽으세요.',
  }));
  const base = new MockBackend();
  const backend: GenerationBackend = {
    draft: async (input, options) => {
      const result = await base.draft(input, options);
      if (input.attempt) return result;
      const questions = result.value as QuestionV2[];
      return { ...result, value: [questions[0], { ...questions[1], choices: [] }, questions[2]] };
    },
    solve: base.solve.bind(base),
    critique: base.critique.bind(base),
  };
  const result = completed(await Array.fromAsync(new PipelineGenerator(backend).generate(request)));
  assert.deepEqual(
    result.exam.questions.map((question) => question.id),
    ['q1', 'q2', 'q3'],
  );
  assert.deepEqual(result.exam.groups[0].questionIds, ['q1', 'q2', 'q3']);
  assert.deepEqual(result.failedSlots, []);
  assert.equal(result.partial, false);
  assert.equal(canExportV2(result.exam), false);
});

function numberedQuestions(explanation: string) {
  return generationRequest(5).slots.map((slot) => ({
    ...syntheticQuestion(slot),
    explanation,
    verification: {
      verdict: 'pass' as const,
      agreed: true,
      reasons: [],
      votes: Array.from({ length: 3 }, () => ({
        kind: 'choice' as const,
        chosen: 1,
        validOptions: [1],
      })),
    },
  }));
}

test('unhandled number-before-label explanations remain aligned with answers and votes', () => {
  for (const explanation of [
    '1이 정답이다. 2와 3은 근거가 없다.',
    '2와 3은 오답이다. 1이 옳다.',
    '1 is the answer. 2 and 3 are incorrect.',
  ]) {
    const questions = numberedQuestions(explanation);
    const result = balanceAnswers(questions);
    assert.deepEqual(
      result.questions.map((question) => question.answer),
      [1, 1, 1, 1, 1],
    );
    assert.equal(result.warnings.length, 5);
    for (const question of result.questions) {
      assert.equal(question.choices[Number(question.answer) - 1], 'They share.');
      assert.equal(question.explanation, explanation);
      assert.deepEqual(question.verification?.votes, questions[0].verification.votes);
      assert.equal(question.reviewed, false);
    }
  }
});

test('ordinary dates, decimals and quantities remain movable and unchanged', () => {
  const explanation = '2026년 1월 2일에 3명씩 4개를 검토했다. The rate was 1.5 percent.';
  const result = balanceAnswers(numberedQuestions(explanation));
  assert.deepEqual(
    result.questions.map((question) => question.answer),
    [1, 2, 3, 4, 5],
  );
  assert.deepEqual(result.warnings, []);
  for (const question of result.questions) {
    assert.equal(question.explanation, explanation);
    assert.equal(question.choices[Number(question.answer) - 1], 'They share.');
  }
});
