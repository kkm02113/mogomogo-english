import { defaultExamSettings } from '../../lib/domain/exam-v2.ts';
import type { GenerationRequest } from '../../lib/contracts/generation.ts';
export function generationRequest(count = 3): GenerationRequest {
  return {
    requestId: crypto.randomUUID(),
    title: '합성 시험',
    difficulty: '보통',
    settings: defaultExamSettings,
    passages: [{ id: 'p1', segments: [{ text: 'Teams share useful ideas.' }] }],
    slots: Array.from({ length: count }, (_, i) => ({
      id: `q${i + 1}`,
      typeId: 'topic',
      passageId: 'p1',
      number: i + 18,
      points: 2,
    })),
  };
}
