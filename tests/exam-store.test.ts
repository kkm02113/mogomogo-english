import test from 'node:test';
import assert from 'node:assert/strict';
import { listExams, saveExam, deleteExam } from '../lib/exam-store.ts';
import { createSampleExam } from '../lib/sample.ts';
import { toExamV2 } from '../lib/domain/legacy.ts';

test('saved exams are returned from the caller-scoped query', async () => {
  const exam = createSampleExam();
  const client = {
    from: (name: string) => {
      assert.equal(name, 'exams');
      return {
        select: () => ({
          order: () => ({ limit: async () => ({ data: [{ data: exam }], error: null }) }),
        }),
      };
    },
  };
  assert.deepEqual(await listExams(client as never), [toExamV2(exam)]);
});

test('saving delegates quota and ownership enforcement to one atomic database function', async () => {
  const exam = createSampleExam();
  let called = false;
  const client = {
    rpc: async (name: string, args: unknown) => {
      assert.equal(name, 'save_exam');
      assert.deepEqual(args, { p_id: exam.id, p_data: toExamV2(exam) });
      called = true;
      return { data: true, error: null };
    },
  };
  await saveExam(client as never, exam);
  assert.equal(called, true);
});

test('quota and cross-account ID collision fail without overwrite', async () => {
  const exam = createSampleExam();
  for (const message of ['exam quota exceeded', 'exam id belongs to another user']) {
    const client = { rpc: async () => ({ data: null, error: { message } }) };
    await assert.rejects(saveExam(client as never, exam), (error: unknown) => {
      assert.equal((error as { status: number }).status, 409);
      if (message === 'exam quota exceeded') assert.match((error as Error).message, /300개/);
      return true;
    });
  }
});

test('deletion reports a row only when the caller can delete it', async () => {
  const makeClient = (rows: unknown[]) => ({
    from: () => ({
      delete: () => ({ eq: () => ({ select: async () => ({ data: rows, error: null }) }) }),
    }),
  });
  assert.equal(await deleteExam(makeClient([{ id: 'a' }]) as never, 'a'), true);
  assert.equal(await deleteExam(makeClient([]) as never, 'a'), false);
});
