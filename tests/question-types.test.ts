import test from 'node:test';
import assert from 'node:assert/strict';
import { registry, questionSchema } from '../lib/question-types/index.ts';
import { nativeTypeIds, questionFixture, invalidFixtures } from './fixtures/question-v2.ts';

test('the registry covers all W2 and W2b types', () => {
  assert.deepEqual(
    Object.keys(registry).sort(),
    [...nativeTypeIds, 'chart', 'notice_match', 'notice_mismatch'].sort(),
  );
  for (const definition of Object.values(registry)) {
    assert.ok(definition.stemTemplate.trim());
    assert.ok(definition.promptFragment.trim());
    assert.ok([2, 3].includes(definition.defaultPoints));
  }
  for (const typeId of ['chart', 'notice_match', 'notice_mismatch', 'unknown'])
    assert.equal(questionSchema.safeParse({ ...questionFixture(), typeId }).success, false);
});

for (const typeId of nativeTypeIds) {
  test(`${typeId}: two self-authored valid variants preserve their structured fields`, () => {
    for (const variant of [0, 1]) {
      const question = questionFixture(typeId, variant);
      assert.deepEqual(questionSchema.parse(question), question);
      assert.equal(registry[typeId].schema.safeParse(question).success, true);
    }
  });
  test(`${typeId}: two invalid variants cannot be stored`, () => {
    for (const question of invalidFixtures(typeId))
      assert.equal(questionSchema.safeParse(question).success, false);
  });
}

test('marks, blank contents, order permutations and unknown fields have strict boundaries', () => {
  const grammar = questionFixture('grammar');
  assert.equal(
    questionSchema.safeParse({
      ...grammar,
      segments: Array.from({ length: 5 }, () => ({
        text: 'word',
        style: 'underline',
        mark: { kind: 'circled', index: 1 },
      })),
    }).success,
    false,
  );
  const blank = questionFixture('blank');
  assert.equal(
    questionSchema.safeParse({ ...blank, segments: [{ text: 'leaked answer', style: 'blank' }] })
      .success,
    false,
  );
  const order = questionFixture('order');
  assert.equal(
    questionSchema.safeParse({
      ...order,
      choices: ['(A)-(B)-(C)', 'A – B – C', '(B)-(A)-(C)', '(B)-(C)-(A)', '(C)-(A)-(B)'],
    }).success,
    false,
  );
  assert.equal(
    questionSchema.safeParse({ ...questionFixture(), undeclared: 'must not disappear' }).success,
    false,
  );
  assert.equal(
    questionSchema.safeParse({ ...grammar, segments: [{ text: '① raw mark' }] }).success,
    false,
  );
});
