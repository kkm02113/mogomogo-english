import test from 'node:test';
import assert from 'node:assert/strict';
import { buildCalibration, calibrationSchema } from '../lib/calibration/build.ts';
import type { ReadingItem } from '../lib/calibration/reading-items.ts';

const item = (number: number, passage: string): ReadingItem => ({
  number,
  typeId: number === 25 ? 'chart' : 'blank',
  passage,
  choices: ['one', 'two words', 'three more words', 'four', 'five'],
  answer: 3,
  glossCount: 1,
  sharedPassageKey: String(number),
  visualOnly: number === 25,
});
const source = (code: string, items: ReadingItem[]) => ({
  code,
  questionSha256: 'a'.repeat(64),
  answerSha256: 'b'.repeat(64),
  questionPages: 8,
  answerPages: 5,
  answerKeyCount: 45,
  items,
});

test('calibration emits only strict numeric percentile ranges with explicit missing measurements', () => {
  const result = buildCalibration([
    source('r01', [item(31, 'PrivateSentinel teams share ideas.'), item(25, 'visual chart')]),
    source('r02', [item(31, 'Small teams share useful ideas.')]),
    source('r03', [item(31, 'Many small teams share useful ideas.')]),
  ]);
  const blank = result.byNumber.find((row) => row.number === 31)!;
  assert.deepEqual(blank.metrics.wordCount, { count: 3, p10: 4.2, p90: 5.8 });
  assert.deepEqual(blank.metrics.outsideBasicVocabularyRatio, { count: 0, p10: null, p90: null });
  assert.deepEqual(result.byNumber.find((row) => row.number === 25)!.metrics.wordCount, {
    count: 0,
    p10: null,
    p90: null,
  });
  assert.equal(JSON.stringify(result).includes('PrivateSentinel'), false);
  assert.equal(calibrationSchema.safeParse({ ...result, passage: 'FORBIDDEN' }).success, false);
  assert.equal(
    calibrationSchema.safeParse({
      ...result,
      sources: [{ ...result.sources[0], filename: 'FORBIDDEN' }],
    }).success,
    false,
  );
  assert.equal(
    calibrationSchema.safeParse({
      ...result,
      byNumber: [
        { ...blank, metrics: { ...blank.metrics, wordCount: { count: 3, p10: 9, p90: 1 } } },
      ],
    }).success,
    false,
  );
});

test('type aggregation deduplicates shared passages and output ordering is stable', () => {
  const first = item(31, 'Small teams share ideas.');
  const second = { ...item(32, first.passage), sharedPassageKey: first.sharedPassageKey };
  const a = source('r01', [first, second]);
  const b = source('r02', [item(31, 'Small teams build useful tools.')]);
  assert.equal(
    buildCalibration([a, b]).byType.find((row) => row.typeId === 'blank')!.sampleCount,
    2,
  );
  assert.deepEqual(
    buildCalibration([a, b]),
    buildCalibration([b, { ...a, items: [second, first] }]),
  );
});
