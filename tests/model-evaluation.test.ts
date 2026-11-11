import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ensureEvaluationReady,
  prepareRuns,
  publicRun,
  scoreSummary,
} from '../scripts/evaluation-core.mjs';

const passages = Array.from({ length: 20 }, (_, index) => ({
  id: `p${index + 1}`,
  passage:
    `Students compare evidence in a classroom discussion ${index}. ` +
    'The source offers details and a conclusion. '.repeat(8),
  types: ['topic'],
  difficulty: '보통',
  count: 3,
}));

test('every candidate receives identical passages in the same order while labels hide model IDs', () => {
  const models = ['anthropic/claude-sonnet-5', 'openai/gpt-6-sol', 'google/gemini-3.1-flash-lite'];
  const { runs } = prepareRuns(passages, models, 7);
  assert.equal(runs.length, 60);
  for (const passage of passages) {
    const rows = runs.filter((run: { passageId: string }) => run.passageId === passage.id);
    assert.equal(rows.length, 3);
    assert.deepEqual(
      rows.map((run: { input: unknown }) => run.input),
      [passage, passage, passage],
    );
    for (const row of rows) assert.ok(!JSON.stringify(publicRun(row)).includes(row.model));
  }
});

test('evaluation refuses missing key or fewer than 20 authorized passages', () => {
  assert.throws(() => ensureEvaluationReady('', passages), /키/);
  assert.throws(() => ensureEvaluationReady('fake', passages.slice(0, 19)), /20/);
});

test('score aggregation counts answer errors and editing time by blind candidate', () => {
  const summary = scoreSummary([
    {
      candidate: 'A',
      wrongAnswer: 1,
      multipleValid: 0,
      unsupportedEvidence: 1,
      distractorPlausibility: 2,
      editMinutes: 8,
      adopted: 0,
    },
    {
      candidate: 'A',
      wrongAnswer: 0,
      multipleValid: 1,
      unsupportedEvidence: 0,
      distractorPlausibility: 4,
      editMinutes: 4,
      adopted: 1,
    },
  ]);
  assert.deepEqual((summary as Record<string, unknown>).A, {
    count: 2,
    wrongAnswerRate: 0.5,
    multipleValidRate: 0.5,
    unsupportedEvidenceRate: 0.5,
    meanDistractorPlausibility: 3,
    meanEditMinutes: 6,
    adoptionRate: 0.5,
  });
});
