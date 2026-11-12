// Throwaway W3 comparison data. Self-authored; never use these as educational items.
import { examV2Schema } from '../../../lib/domain/exam-v2.ts';
import { questionFixture } from '../../../tests/fixtures/question-v2.ts';

export const profile = {
  page: { widthMm: 210, heightMm: 297, margin: { top: 22, bottom: 18, left: 16, right: 16 } },
  columns: { count: 2, gapMm: 9, dividerPt: 0.36 },
  bodyPt: 9.5,
  leadingPt: 13.5,
  stemPt: 10,
  questionGapPt: 12,
};
const sentences = [
  'A class designed a reading corner where neighbors could exchange ideas and share useful tools.',
  'Before changing the plan, each team listened to a visitor and wrote down one careful observation.',
  'The first version was simple, yet it helped the learners notice a problem that a longer meeting had missed.',
  'They compared several explanations and asked whether the available evidence supported their favorite answer.',
  'A useful decision does not require everyone to think alike; it requires them to explain their reasons clearly.',
  'After a short trial, the group revised the instructions so that a new visitor could complete the task alone.',
];
const passage = (n = 6) =>
  Array.from({ length: n }, (_, i) => sentences[i % sentences.length]).join(' ');
function marked(kind, underline = false) {
  return ['share', 'listen', 'compare', 'revise', 'explain'].flatMap((text, i) => [
    { text: `${sentences[i]} ` },
    { text, mark: { kind, index: i + 1 }, ...(underline ? { style: 'underline' } : {}) },
    { text: '. ' },
  ]);
}
function makeQuestion(typeId, index) {
  const q = {
    ...questionFixture(typeId),
    id: `q${index}`,
    passageId: `p${index}`,
    stem: `항목 ${index}: ${typeId} 조판 비교용 합성 발문을 읽고 답하시오.`,
    points: index % 4 === 0 ? 3 : 2,
    reviewed: true,
    evidence: [{ quote: 'Self-authored layout fixture.' }],
    glosses: [{ term: 'revise', meaning: '수정하다' }],
  };
  q.segments = [{ text: passage() }];
  if (['grammar', 'vocab_context'].includes(typeId)) q.segments = marked('circled', true);
  if (['long_vocab', 'reference'].includes(typeId)) q.segments = marked('letter', true);
  if (typeId === 'irrelevant') q.segments = marked('circled');
  if (typeId === 'implied_meaning')
    q.segments = [
      { text: sentences[0] },
      { text: 'A small beginning can open a wider door.', style: 'underline' },
      { text: passage(4) },
    ];
  if (typeId === 'blank')
    q.segments = [{ text: passage(3) }, { text: '', style: 'blank' }, { text: passage(2) }];
  if (typeId === 'insertion') {
    q.given = 'The revised instructions made the next trial easier to complete.';
    q.segments = Array.from({ length: 5 }, (_, i) => [
      { text: sentences[i] },
      { text: '', mark: { kind: 'slot', index: i + 1 } },
    ]).flat();
  }
  if (['order', 'long_order'].includes(typeId)) {
    q.given = typeId === 'order' ? sentences[0] : undefined;
    q.parts = (typeId === 'order' ? ['A', 'B', 'C'] : ['A', 'B', 'C', 'D']).map((label, i) => ({
      label,
      segments: [{ text: `${sentences[i]} ${sentences[i + 1]}` }],
    }));
  }
  return q;
}
function exam(key, questions, groups = [], shared = []) {
  const value = examV2Schema.parse({
    schemaVersion: 2,
    id: `c103fa29-0c51-4dd7-86a9-${String(key).padStart(12, '0')}`,
    title: ['한 지문 5문항', '28문항 모의고사형', '서술형 포함 내신형'][key - 1],
    settings: {
      academyName: '모고모고 비교 학원',
      grade: 2,
      round: 1,
      paper: 'A4',
      columns: 2,
      startNumber: key === 2 ? 18 : 1,
      showPoints: true,
    },
    passages: [
      ...shared,
      ...questions.map((q) => ({ id: q.passageId, segments: q.segments || [{ text: passage() }] })),
    ].filter((p, i, all) => all.findIndex((item) => item.id === p.id) === i),
    groups,
    questions,
    difficulty: '보통',
    sample: false,
    createdAt: '2026-11-12T00:00:00.000Z',
    provenance: { origin: 'teacher' },
  });
  return { key: ['shared-5', 'mock-28', 'worksheet'][key - 1], exam: value };
}
export function fixtures() {
  const small = Array.from({ length: 5 }, (_, i) => {
    const q = makeQuestion(['purpose', 'claim', 'gist', 'topic', 'content_mismatch'][i], i + 1);
    delete q.segments;
    q.passageId = 'shared-small';
    return q;
  });
  const types = [
    'purpose',
    'mood_change',
    'claim',
    'implied_meaning',
    'gist',
    'topic',
    'title',
    'topic',
    'content_mismatch',
    'topic',
    'topic',
    'grammar',
    'vocab_context',
    'blank',
    'blank',
    'blank',
    'blank',
    'irrelevant',
    'order',
    'order',
    'insertion',
    'insertion',
    'summary',
    'long_title',
    'long_vocab',
    'long_order',
    'reference',
    'long_content_mismatch',
  ];
  const mock = types.map((type, i) => makeQuestion(type, i + 1));
  const longSource = { id: 'shared-long', segments: marked('letter', true) };
  for (const i of [23, 24]) {
    mock[i].passageId = longSource.id;
    delete mock[i].segments;
  }
  const narrative = { id: 'shared-narrative', segments: marked('letter', true) };
  for (const i of [25, 26, 27]) {
    mock[i].passageId = narrative.id;
    delete mock[i].segments;
  }
  // Reference annotations are printed inside the A-D parts as well as the shared source.
  mock[25].parts = ['A', 'B', 'C', 'D'].map((label, i) => ({
    label,
    segments: i === 0 ? narrative.segments : [{ text: sentences[i] }],
  }));
  const worksheet = ['grammar', 'blank', 'summary', 'topic'].map((type, i) =>
    makeQuestion(type, i + 1),
  );
  for (const i of [5, 6])
    worksheet.push({
      id: `q${i}`,
      typeId: 'legacy',
      legacyType: 'writing',
      stem: `항목 ${i}: 이유와 근거를 영어 문장으로 쓰시오.`,
      points: 3,
      passageId: `p${i}`,
      segments: [
        { text: passage(i === 5 ? 22 : 6) + ' Literal text: <b>plain</b> #read("not-a-file").' },
      ],
      choices: [],
      answer: 'A teacher-written answer.',
      explanation: 'Synthetic layout only.',
      evidence: [{ quote: 'Synthetic.' }],
      reviewed: true,
    });
  return [
    exam(
      1,
      small,
      [
        {
          id: 'g-small',
          passageId: 'shared-small',
          questionIds: small.map((q) => q.id),
          instruction: '다음 공유 지문을 읽고 다섯 물음에 답하시오.',
        },
      ],
      [{ id: 'shared-small', segments: [{ text: passage() }] }],
    ),
    exam(
      2,
      mock,
      [
        {
          id: 'g-long',
          passageId: longSource.id,
          questionIds: [mock[23].id, mock[24].id],
          instruction: '다음 글을 읽고 두 물음에 답하시오.',
        },
        {
          id: 'g-narrative',
          passageId: narrative.id,
          questionIds: mock.slice(25).map((q) => q.id),
          instruction: '다음 글을 읽고 세 물음에 답하시오.',
        },
      ],
      [longSource, narrative],
    ),
    exam(3, worksheet),
  ];
}
