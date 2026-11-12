import test from 'node:test';
import assert from 'node:assert/strict';
import { measureDifficulty } from '../lib/difficulty/metrics.ts';
import { percentile } from '../lib/calibration/statistics.ts';
import { difficultyMetricsSchema } from '../lib/calibration/schema.ts';

test('difficulty counts sentences and English words without returning the passage', () => {
  const value = measureDifficulty({
    passage: 'Small teams learn together. They explain why ideas work!',
  });
  assert.equal(value.wordCount, 9);
  assert.equal(value.sentenceCount, 2);
  assert.equal(value.meanSentenceLength, 4.5);
  assert.equal(value.outsideBasicVocabularyRatio, null);
  assert.equal(value.choiceLengthStdDev, null);
  assert.equal(JSON.stringify(value).includes('Small teams'), false);
});

test('word tokenization keeps contractions and sentence counting respects abbreviations', () => {
  const value = measureDifficulty({ passage: "Dr. Lee can't wait. We’re ready!" });
  assert.equal(value.wordCount, 6);
  assert.equal(value.sentenceCount, 2);
  assert.equal(value.meanSentenceLength, 3);
});

test('unapproved vocabulary stays unmeasured and an injected vocabulary counts token occurrences', () => {
  const input = { passage: 'Red red blue.' };
  assert.equal(measureDifficulty(input).outsideBasicVocabularyRatio, null);
  assert.equal(
    measureDifficulty({ ...input, basicVocabulary: new Set(['blue']) }).outsideBasicVocabularyRatio,
    0.666667,
  );
  assert.equal(
    measureDifficulty({ ...input, basicVocabulary: new Set(['red', 'blue']) })
      .outsideBasicVocabularyRatio,
    0,
  );
});

test('clause markers and caller-measured glosses remain explicit proxies', () => {
  const value = measureDifficulty({
    passage: 'We listen because people explain what they need.',
    glossCount: 2,
  });
  assert.equal(value.clauseMarkerCount, 2);
  assert.equal(value.glossCount, 2);
});

test('choice dispersion and unique longest correct option are measured', () => {
  const value = measureDifficulty({
    passage: '',
    choices: ['one step', 'two steps', 'three careful steps'],
    answer: 3,
  });
  assert.equal(value.choiceLengthMean, 2.333333);
  assert.equal(value.choiceLengthStdDev, 0.471405);
  assert.equal(value.choiceLengthRange, 1);
  assert.equal(value.answerUniqueLongest, 1);
  assert.equal(value.answerUniqueFormat, 0);
});

test('ties are not unique longest and an unknown answer is not treated as a negative finding', () => {
  const input = { passage: '', choices: ['one step', 'two steps', 'three steps'] };
  assert.equal(measureDifficulty({ ...input, answer: 2 }).answerUniqueLongest, 0);
  assert.equal(measureDifficulty(input).answerUniqueLongest, null);
  assert.equal(measureDifficulty(input).answerUniqueFormat, null);
});

test('a uniquely different correct choice format is flagged', () => {
  const value = measureDifficulty({
    passage: '',
    choices: ['quiet room', 'busy street', 'sad → happy'],
    answer: 3,
  });
  assert.equal(value.answerUniqueFormat, 1);
});

test('empty and punctuation-only passages have no fabricated sentence or vocabulary values', () => {
  for (const passage of ['', '... 123 !!!']) {
    const value = measureDifficulty({ passage, basicVocabulary: new Set() });
    assert.equal(value.wordCount, 0);
    assert.equal(value.sentenceCount, 0);
    assert.equal(value.meanSentenceLength, 0);
    assert.equal(value.outsideBasicVocabularyRatio, null);
  }
});

test('invalid answer indices and gloss counts are rejected', () => {
  for (const answer of [0, 2, 1.5])
    assert.throws(() => measureDifficulty({ passage: '', choices: ['one'], answer }), RangeError);
  assert.throws(() => measureDifficulty({ passage: '', glossCount: -1 }), RangeError);
});

test('numeric output contract rejects nested text, unknown fields and non-finite numbers', () => {
  const value = measureDifficulty({ passage: 'A short synthetic sentence.' });
  assert.equal(difficultyMetricsSchema.safeParse(value).success, true);
  assert.equal(
    difficultyMetricsSchema.safeParse({ ...value, passage: 'DO_NOT_PUBLISH' }).success,
    false,
  );
  assert.equal(difficultyMetricsSchema.safeParse({ ...value, wordCount: Infinity }).success, false);
  assert.equal(
    difficultyMetricsSchema.safeParse({ ...value, wordCount: 'DO_NOT_PUBLISH' }).success,
    false,
  );
});

test('percentiles interpolate deterministically and distinguish missing samples', () => {
  assert.equal(percentile([30, 10, 20], 10), 12);
  assert.equal(percentile([30, 10, 20], 90), 28);
  assert.equal(percentile([7], 90), 7);
  assert.equal(percentile([null, 10, 20], 50), 15);
  assert.equal(percentile([], 10), null);
  assert.throws(() => percentile([Infinity], 10), RangeError);
  assert.throws(() => percentile([10], 101), RangeError);
});
