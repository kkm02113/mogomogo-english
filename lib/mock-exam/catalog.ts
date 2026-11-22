import type { TypeId } from '../question-types/index.ts';

type MockSlot = {
  number: number;
  typeId: TypeId;
  label: string;
  points: 2 | 3;
  group?: string;
};
const types: [TypeId, string][] = [
  ['purpose', '목적'],
  ['mood_change', '심경 변화'],
  ['claim', '주장'],
  ['implied_meaning', '함축 의미'],
  ['gist', '요지'],
  ['topic', '주제'],
  ['title', '제목'],
  ['chart', '도표'],
  ['content_mismatch', '내용 불일치'],
  ['notice_mismatch', '안내문 불일치'],
  ['notice_match', '안내문 일치'],
  ['grammar', '어법'],
  ['vocab_context', '어휘'],
  ['blank', '빈칸 추론'],
  ['blank', '빈칸 추론'],
  ['blank', '빈칸 추론'],
  ['blank', '빈칸 추론'],
  ['irrelevant', '무관한 문장'],
  ['order', '글의 순서'],
  ['order', '글의 순서'],
  ['insertion', '문장 삽입'],
  ['insertion', '문장 삽입'],
  ['summary', '요약문'],
  ['long_title', '장문 제목'],
  ['long_vocab', '장문 어휘'],
  ['long_order', '장문 순서'],
  ['reference', '지칭 추론'],
  ['long_content_mismatch', '장문 내용 불일치'],
];
export const mockSlots: MockSlot[] = types.map(([typeId, label], index) => {
  const number = index + 18;
  return {
    number,
    typeId,
    label,
    points: [21, 30, 32, 34, 37, 39, 42].includes(number) ? 3 : 2,
    ...(number >= 41 ? { group: number < 43 ? 'long-41' : 'long-43' } : {}),
  };
});
export const wizardSteps = ['passages', 'blueprint', 'confirm'] as const;
