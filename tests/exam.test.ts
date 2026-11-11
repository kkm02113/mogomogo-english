import test from 'node:test';
import assert from 'node:assert/strict';
import { parseQuestions, canExport, type Exam } from '../lib/exam.ts';
const item = {
  type: 'topic',
  prompt: '글의 주제는?',
  passage: 'Small changes help a community grow.',
  choices: ['A', 'B', 'C', 'D', 'E'],
  answer: '1',
  explanation: '작은 변화의 힘을 설명한다.',
  evidence: 'Small changes',
  reviewed: true,
};
test('AI cannot approve its own question', () => {
  const result = parseQuestions(JSON.stringify({ questions: [item] }), 1, ['topic']);
  assert.equal(result.length, 1);
  assert.equal(result[0].reviewed, false);
  assert.equal(result[0].answer, '1');
});
test('reject invalid answer, duplicate choices, empty explanation and truncated batch', () => {
  for (const change of [
    { answer: '6' },
    { choices: ['A', 'A', 'C', 'D', 'E'] },
    { explanation: '' },
    { type: 'unknown' },
  ])
    assert.throws(() =>
      parseQuestions(JSON.stringify({ questions: [{ ...item, ...change }] }), 1, ['topic']),
    );
  assert.throws(() => parseQuestions(JSON.stringify({ questions: [item] }), 3, ['topic']));
});
test('accept JSON fences, reject text and missing requested type', () => {
  assert.equal(
    parseQuestions('```json\n' + JSON.stringify({ questions: [item] }) + '\n```', 1, ['topic'])
      .length,
    1,
  );
  assert.throws(() => parseQuestions('not json', 1, ['topic']));
  assert.throws(() =>
    parseQuestions(JSON.stringify({ questions: [item, item] }), 2, ['topic', 'order']),
  );
});
test('export is blocked for unreviewed, empty or invalid questions', () => {
  const exam = { title: '연습', questions: [{ ...item, id: '1', reviewed: false }] } as Exam;
  assert.equal(canExport(exam), false);
  assert.equal(canExport({ ...exam, questions: [] }), false);
  assert.equal(
    canExport({ ...exam, questions: [{ ...exam.questions[0], reviewed: true, answer: '6' }] }),
    false,
  );
  assert.equal(canExport({ ...exam, questions: [{ ...exam.questions[0], reviewed: true }] }), true);
});

test('normalizes duplicate choice numbers and grammar markers', () => {
  const grammar = {
    ...item,
    type: 'grammar',
    passage: 'She ①walked and ②placed pots. He ③read, ④noticed, and ⑤bringing plants.',
    choices: ['1', '2', '3', '4', '5'],
    answer: '5',
  };
  const [question] = parseQuestions(JSON.stringify({ questions: [grammar] }), 1, ['grammar']);
  assert.deepEqual(question.choices, ['walked', 'placed', 'read', 'noticed', 'bringing']);
  const [topic] = parseQuestions(
    JSON.stringify({
      questions: [
        { ...item, choices: ['1. First', '2. Second', '3. Third', '4. Fourth', '5. Fifth'] },
      ],
    }),
    1,
    ['topic'],
  );
  assert.deepEqual(topic.choices, ['First', 'Second', 'Third', 'Fourth', 'Fifth']);
});
