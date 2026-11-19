import test from 'node:test';
import assert from 'node:assert/strict';
import { toExamView } from '../lib/exam.ts';
import { examV2Schema } from '../lib/domain/exam-v2.ts';
import { examFixture } from './fixtures/exam-v2.ts';
import { questionFixture } from './fixtures/question-v2.ts';
import { readingView } from '../lib/review/reading.ts';

test('canonical source coordinates highlight across circled display markers and retain underlines', () => {
  const q = questionFixture('grammar');
  const exam = examV2Schema.parse({
    ...examFixture(),
    questions: [{ ...q, evidence: [{ quote: 'sharelearnhelpgrowcare', start: 0, end: 22 }] }],
  });
  const view = readingView(toExamView(exam).questions[0]);
  assert.equal(view.found, true);
  const runs = view.blocks.flatMap((block) => block.runs);
  assert.equal(
    runs
      .filter((run) => run.marked)
      .map((run) => run.text)
      .join(''),
    'sharelearnhelpgrowcare',
  );
  assert.equal(runs.filter((run) => run.underline).length, 5);
  assert.equal(
    runs.filter((run) => run.marked).some((run) => /[①②③④⑤]/.test(run.text)),
    false,
  );
});

test('order parts and summary keep semantic underline, blank and uppercase labels independent of evidence', () => {
  const order = examV2Schema.parse({ ...examFixture(), questions: [questionFixture('order')] })
    .questions[0];
  order.parts![0].segments[0].style = 'underline';
  const ordered = toExamView(examV2Schema.parse({ ...examFixture(), questions: [order] }))
    .questions[0];
  assert.ok(
    readingView(ordered).blocks.some((block) =>
      block.runs.some((run) => run.underline && run.text === 'Teams share.'),
    ),
  );
  const summary = examV2Schema.parse({ ...examFixture(), questions: [questionFixture('summary')] })
    .questions[0];
  assert.equal(summary.typeId, 'summary');
  summary.data!.summary[0].style = 'underline';
  const question = toExamView(examV2Schema.parse({ ...examFixture(), questions: [summary] }))
    .questions[0];
  const last = readingView(question).blocks.at(-1)!;
  assert.equal(last.runs.filter((run) => run.blank).length, 2);
  assert.equal(last.runs.filter((run) => /\([AB]\)/.test(run.text)).length, 2);
  assert.ok(last.runs.some((run) => run.underline && run.text === 'Teams '));
  assert.equal(
    last.runs.some((run) => run.marked),
    false,
  );
});

test('unfinished editable body uses the current draft rather than its canonical source snapshot', () => {
  const question = toExamView(examV2Schema.parse(examFixture())).questions[0];
  question.passage = '<script>literal</script> changed body';
  question.evidence = 'changed body';
  const result = readingView(question);
  assert.equal(
    result.blocks
      .flatMap((block) => block.runs)
      .map((run) => run.text)
      .join(''),
    '<script>literal</script> changed body',
  );
  assert.equal(result.found, true);
});
