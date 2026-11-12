import { questionFixture } from './question-v2.ts';

export function examFixture(count = 1) {
  return {
    schemaVersion: 2,
    id: 'b8fe5d36-865f-4fd5-89c4-46892500c893',
    title: '합성 시험지',
    settings: {
      academyName: '연습 학원',
      grade: 2,
      round: 1,
      paper: 'A4',
      columns: 2,
      startNumber: 18,
      showPoints: true,
    },
    difficulty: '보통',
    createdAt: '2026-11-12T00:00:00.000Z',
    sample: false,
    passages: Array.from({ length: 3 }, (_, index) => ({
      id: `p${index + 1}`,
      segments: [{ text: 'Teams share useful ideas.' }],
    })),
    groups: [],
    questions: Array.from({ length: count }, (_, index) => ({
      ...questionFixture('topic'),
      id: `q${index + 1}`,
      passageId: `p${(index % 3) + 1}`,
    })),
  };
}
