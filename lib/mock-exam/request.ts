import type { GenerationRequest } from '../contracts/generation.ts';
import { defaultExamSettings } from '../domain/exam-v2.ts';
import { mockSlots } from './catalog.ts';
import { mockDraftSchema, type MockDraft } from './draft.ts';
import { parseLegacySegments } from '../domain/legacy-segments.ts';
import { segmentsSchema } from '../domain/annotations.ts';

export function validatePassages(draft: MockDraft): string[] {
  return draft.passages.flatMap((passage) => {
    if (passage.text.length > 12000)
      return [`${passage.label}: 지문은 12,000자까지 입력할 수 있습니다.`];
    if (passage.text.trim().split(/\s+/).filter(Boolean).length < 50)
      return [`${passage.label}: 50단어 이상 입력해 주세요.`];
    if (!segmentsSchema.safeParse(parseLegacySegments(passage.text)).success)
      return [`${passage.label}: 지문의 표식이 너무 많습니다. 지문을 나눠 주세요.`];
    return [];
  });
}
export function collectMockSources(draft: MockDraft) {
  const used = new Set(draft.rows.filter((row) => row.enabled).map((row) => row.passageId));
  const sources = draft.passages
    .filter((passage) => used.has(passage.id))
    .flatMap((passage) => passage.webSources);
  return [...new Map(sources.map((source) => [source.url, source])).values()];
}
export function validateBlueprint(draft: MockDraft): string[] {
  const selected = draft.rows.filter((row) => row.enabled);
  const errors: string[] = [];
  if (!selected.length) errors.push('생성할 문항을 하나 이상 선택해 주세요.');
  for (const row of selected) {
    if (!draft.passages.some((passage) => passage.id === row.passageId))
      errors.push(`${row.number}번에 지문을 연결해 주세요.`);
  }
  if (collectMockSources(draft).length > 4)
    errors.push('공식 출처는 한 시험지에 최대 4개까지 연결할 수 있습니다.');
  return errors;
}
export type MockGenerationInput = GenerationRequest & { schemaVersion: 2 };
export function buildMockRequest(
  draft: MockDraft,
  title: string,
  difficulty: GenerationRequest['difficulty'],
  requestId = crypto.randomUUID(),
): MockGenerationInput {
  if (!mockDraftSchema.safeParse(draft).success) throw new Error('구성표 초안을 확인해 주세요.');
  const errors = [...validatePassages(draft), ...validateBlueprint(draft)];
  if (errors.length) throw new Error(errors[0]);
  const selected = draft.rows.filter((row) => row.enabled).sort((a, b) => a.number - b.number);
  const used = new Set(selected.map((row) => row.passageId));
  const slots: GenerationRequest['slots'] = selected.map((row, index) => {
    const slot = mockSlots.find((item) => item.number === row.number)!;
    return {
      id: `slot-${row.number}`,
      typeId: slot.typeId!,
      passageId: row.passageId,
      number: draft.numbering === 'original' ? row.number : index + 1,
      points: row.points,
      ...(slot.group
        ? { groupId: slot.group, groupInstruction: '다음 글을 읽고 물음에 답하시오.' }
        : {}),
    };
  });
  const request: MockGenerationInput = {
    schemaVersion: 2,
    requestId,
    title: title.trim() || '고2 영어 모의 연습',
    difficulty,
    settings: { ...defaultExamSettings, paper: draft.paper, startNumber: slots[0].number },
    passages: draft.passages
      .filter((passage) => used.has(passage.id))
      .map((passage) => ({
        id: passage.id,
        segments: parseLegacySegments(passage.text),
        provenance: passage.webSources.length
          ? { origin: 'ai-draft' as const, url: passage.webSources[0].url }
          : { origin: 'teacher' as const },
      })),
    slots,
  };
  if (new TextEncoder().encode(JSON.stringify(request)).length > 200000)
    throw new Error('요청 크기가 200,000바이트를 넘습니다. 지문이나 문항을 나눠 주세요.');
  return request;
}
