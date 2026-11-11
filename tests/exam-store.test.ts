import test from 'node:test';
import assert from 'node:assert/strict';
import { listExams, saveExam, deleteExam } from '../lib/exam-store.ts';
import { createSampleExam } from '../lib/sample.ts';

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
  assert.deepEqual(await listExams(client as never), [exam]);
});

test('saving delegates quota and ownership enforcement to one atomic database function', async () => {
  const exam = createSampleExam();
  let called = false;
  const client = {
    rpc: async (name: string, args: unknown) => {
      assert.equal(name, 'save_exam');
      assert.deepEqual(args, { p_id: exam.id, p_data: exam });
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
    await assert.rejects(saveExam(client as never, exam));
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
