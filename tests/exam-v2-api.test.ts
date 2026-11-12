import test from 'node:test';
import assert from 'node:assert/strict';
import { createExamHandlers } from '../lib/domain/exams-handler.ts';
import { examV2Schema, type ExamV2 } from '../lib/domain/exam-v2.ts';
import { ApiError } from '../lib/http.ts';
import { createSampleExam } from '../lib/sample.ts';
import { toExamV2 } from '../lib/domain/legacy.ts';
import { examFixture } from './fixtures/exam-v2.ts';
import { nativeTypeIds, questionFixture } from './fixtures/question-v2.ts';
import { validQuestion as validLegacyQuestion } from '../lib/domain/exam-v1.ts';

function memoryStore() {
  const rows = new Map<string, { owner: string; data: unknown }>();
  let writes = 0;
  const handlers = (owner: string | null) =>
    createExamHandlers({
      requireUser: async () => {
        if (!owner) throw new ApiError('로그인이 필요합니다.', 401);
        return {
          client: {
            rpc: async (name: string, args: { p_id: string; p_data: ExamV2 }) => {
              assert.equal(name, 'save_exam');
              if (rows.has(args.p_id) && rows.get(args.p_id)?.owner !== owner)
                return { error: { message: 'exam id belongs to another user' } };
              writes++;
              rows.set(args.p_id, { owner, data: structuredClone(args.p_data) });
              return { error: null };
            },
            from: () => ({
              select: () => ({
                order: () => ({
                  limit: async (limit: number) => {
                    assert.equal(limit, 300);
                    return {
                      data: [...rows.values()]
                        .filter((row) => row.owner === owner)
                        .map(({ data }) => ({ data })),
                      error: null,
                    };
                  },
                }),
              }),
            }),
          } as never,
        };
      },
    });
  return {
    rows,
    handlers,
    get writes() {
      return writes;
    },
  };
}
function request(exam: unknown, origin = 'https://academy.test') {
  return new Request('https://academy.test/api/exams', {
    method: 'POST',
    headers: { 'content-type': 'application/json', origin },
    body: JSON.stringify({ exam }),
  });
}
function fullExam() {
  const fixture = examFixture();
  const verdict = {
    verdict: 'review',
    votes: [{ kind: 'choice', chosen: 1, validOptions: [1] }],
    agreed: false,
    reasons: ['교사 검토 필요'],
  };
  return examV2Schema.parse({
    ...fixture,
    questions: Array.from({ length: 60 }, (_, index) => ({
      ...questionFixture(nativeTypeIds[index % nativeTypeIds.length]),
      id: `q${index + 1}`,
      passageId: `p${(index % 3) + 1}`,
      standardCodes: ['SYNTHETIC'],
      verification: verdict,
      difficulty: { target: '보통', warnings: ['합성 기준'] },
      provenance: { origin: 'teacher', seed: '직접 작성한 합성 자료. '.repeat(250) },
      glosses: [{ term: 'team', meaning: '팀' }],
    })),
    groups: [
      {
        id: 'group-1',
        passageId: 'p1',
        questionIds: ['q1', 'q4'],
        instruction: '다음 글을 읽고 물음에 답하시오.',
      },
    ],
    verification: [{ ...verdict, index: 0, questionId: 'q1' }],
    qualityWarnings: [
      {
        id: 'warn-1',
        questionId: 'q1',
        reason: '검토',
        evidence: '합성 근거',
        acknowledgedAt: null,
      },
    ],
    provenance: { origin: 'teacher' },
  });
}

test('actual handlers and store roundtrip sixty questions without stripping structured fields', async () => {
  const store = memoryStore();
  const handlers = store.handlers('teacher-a');
  const exam = fullExam();
  assert.ok(new TextEncoder().encode(JSON.stringify({ exam })).length > 200000);
  const response = await handlers.POST(request(exam));
  assert.equal(response.status, 200);
  assert.equal(store.writes, 1);
  assert.deepEqual((await (await handlers.GET()).json()).exams, [exam]);
  assert.deepEqual((await (await store.handlers('teacher-b').GET()).json()).exams, []);
  assert.equal((await store.handlers('teacher-b').POST(request(exam))).status, 409);
  assert.equal(store.writes, 1);
});

test('previously accepted legacy choice spacing keeps the whole library readable and resavable', async () => {
  const store = memoryStore();
  const ordinary = createSampleExam();
  const legacy = createSampleExam();
  legacy.questions[0].choices = [
    'Useful group work',
    'Useful  group work',
    'Three',
    'Four',
    'Five',
  ];
  assert.equal(validLegacyQuestion(legacy.questions[0] as never), true);
  for (const exam of [ordinary, legacy])
    store.rows.set(exam.id, { owner: 'teacher-a', data: exam });
  const handlers = store.handlers('teacher-a');
  const response = await handlers.GET();
  assert.equal(response.status, 200);
  const { exams } = await response.json();
  assert.equal(exams.length, 2);
  assert.deepEqual(exams[1].questions[0].choices, legacy.questions[0].choices);
  assert.equal((await handlers.POST(request(legacy))).status, 200);
  assert.deepEqual(store.rows.get(legacy.id)?.data, toExamV2(legacy));
  const native = {
    ...examFixture(),
    questions: [{ ...questionFixture('topic'), choices: legacy.questions[0].choices }],
  };
  assert.equal(examV2Schema.safeParse(native).success, false);
});

test('legacy POST and existing saved rows normalize to v2 on the persistence boundary', async () => {
  const store = memoryStore();
  const sample = createSampleExam();
  const handlers = store.handlers('teacher-a');
  assert.equal((await handlers.POST(request(sample))).status, 200);
  assert.deepEqual(store.rows.get(sample.id)?.data, toExamV2(sample));
  store.rows.set(sample.id, { owner: 'teacher-a', data: sample });
  assert.deepEqual((await (await handlers.GET()).json()).exams, [toExamV2(sample)]);
});

test('invalid inputs, unknown fields, origin, size and authentication cannot write', async () => {
  const store = memoryStore();
  const handlers = store.handlers('teacher-a');
  const exam = examFixture();
  for (const invalid of [
    { ...exam, unsupported: true },
    { ...exam, questions: [{ ...exam.questions[0], undeclared: 'must not disappear' }] },
    { ...exam, questions: [{ ...exam.questions[0], typeId: 'chart' }] },
    { ...exam, questions: [{ ...exam.questions[0], answer: 6 }] },
    { ...exam, schemaVersion: 3 },
  ])
    assert.equal((await handlers.POST(request(invalid))).status, 400);
  assert.equal((await handlers.POST(request(exam, 'https://evil.test'))).status, 403);
  assert.equal((await handlers.POST(request({ padding: 'x'.repeat(2000001) }))).status, 413);
  assert.equal((await store.handlers(null).POST(request(exam))).status, 401);
  assert.equal((await store.handlers(null).GET()).status, 401);
  assert.equal(store.writes, 0);
});
