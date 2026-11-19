import test from 'node:test';
import assert from 'node:assert/strict';
import { mockSlots } from '../lib/mock-exam/catalog.ts';
import {
  createMockDraft,
  mockDraftSchema,
  applyPreset,
  updateRowPassage,
  removePassage,
} from '../lib/mock-exam/draft.ts';
import {
  buildMockRequest,
  validatePassages,
  validateBlueprint,
  collectMockSources,
} from '../lib/mock-exam/request.ts';
import { parseGenerationInput } from '../lib/generation/api-input.ts';
import { MockGenerator } from '../lib/generation/pipeline.ts';
import { canExportV2 } from '../lib/domain/exam-v2.ts';
import { renderSegments } from '../lib/domain/legacy-segments.ts';

const text =
  'Teachers compare original classroom evidence before preparing a careful lesson. '.repeat(8);

test('marked teacher text becomes canonical segments without changing its displayed bytes', () => {
  const marked = `(A) ${text} (a) First detail. ① Second detail.`;
  const request = buildMockRequest(createMockDraft(marked), '표식 보존', '보통');
  assert.equal(parseGenerationInput(request).canonical, true);
  assert.equal(renderSegments(request.passages[0].segments), marked);
  assert.equal(request.passages[0].segments.filter((segment) => segment.mark).length, 3);
});

test('an unfinished optional label and a partial-generation receipt survive storage validation', () => {
  const draft = createMockDraft(text);
  draft.passages[0].label = '';
  assert.equal(mockDraftSchema.safeParse(draft).success, true);
  const receipt = { examId: crypto.randomUUID(), expected: 25, generated: 12, failed: 13 };
  const restored = mockDraftSchema.parse({ ...draft, result: receipt });
  assert.deepEqual(restored.result, receipt);
});

test('the full preset generates every slot from 18–45 including the visual types', () => {
  assert.deepEqual(
    mockSlots.map((slot) => slot.number),
    Array.from({ length: 28 }, (_, i) => i + 18),
  );
  const request = buildMockRequest(createMockDraft(text), '직접 만든 시험', '보통');
  assert.equal(request.slots.length, 28);
  assert.deepEqual(
    request.slots.filter((slot) => [25, 27, 28].includes(slot.number)).map((slot) => slot.typeId),
    ['chart', 'notice_mismatch', 'notice_match'],
  );
  assert.equal(
    request.slots.reduce((sum, slot) => sum + slot.points, 0),
    63,
  );
  assert.equal(request.slots[0].number, 18);
  assert.equal(parseGenerationInput(request).canonical, true);
});

test('a stored full draft keeps its explicit choices until the full preset is applied again', () => {
  const draft = createMockDraft(text);
  draft.rows = draft.rows.map((row) => ({ ...row, enabled: ![25, 27, 28].includes(row.number) }));
  const restored = mockDraftSchema.parse(JSON.parse(JSON.stringify(draft)));
  assert.equal(restored.preset, 'custom');
  assert.equal(buildMockRequest(restored, '', '보통').slots.length, 25);
  assert.equal(buildMockRequest(applyPreset(restored, 'full'), '', '보통').slots.length, 28);
});

test('hard preset selects exactly blanks/order/insertion and custom starts empty', () => {
  const draft = applyPreset(createMockDraft(text), 'hard');
  const request = buildMockRequest(draft, '', '심화');
  assert.deepEqual(
    request.slots.map((slot) => slot.number),
    [31, 32, 33, 34, 36, 37, 38, 39],
  );
  assert.equal(
    request.slots.reduce((sum, slot) => sum + slot.points, 0),
    20,
  );
  assert.equal(request.difficulty, '심화');
  assert.ok(validateBlueprint(applyPreset(draft, 'custom')).length);
});

test('shared passage updates propagate within each long group, including excluded members', () => {
  const draft = createMockDraft(text);
  draft.passages.push({ ...draft.passages[0], id: 'p2', label: '지문2' });
  const changed = updateRowPassage(draft, 42, 'p2');
  assert.deepEqual(
    changed.rows
      .filter((row) => row.number === 41 || row.number === 42)
      .map((row) => row.passageId),
    ['p2', 'p2'],
  );
  const request = buildMockRequest(changed, '묶음 시험', '보통');
  assert.equal(
    new Set(
      request.slots
        .filter((slot) => slot.number >= 41 && slot.number <= 42)
        .map((slot) => slot.groupId),
    ).size,
    1,
  );
  assert.equal(request.slots.find((slot) => slot.number === 43)?.passageId, 'passage-1');
  assert.throws(() => updateRowPassage(draft, 42, 'missing'));
});

test('removing a passage clears its links and preserves other inputs', () => {
  const draft = createMockDraft(text);
  draft.passages.push({
    ...draft.passages[0],
    id: 'p2',
    label: '지문2',
    text: text + 'More evidence.',
  });
  draft.activePassageId = 'p2';
  const changed = updateRowPassage(draft, 18, 'p2');
  const removed = removePassage(changed, 'p2');
  assert.equal(removed.activePassageId, 'passage-1');
  assert.equal(removed.rows.find((row) => row.number === 18)?.passageId, '');
  assert.equal(removed.passages[0].text, text);
  assert.ok(validateBlueprint(removed).length);
  assert.equal(removePassage(removed, 'passage-1').passages.length, 1);
});

test('request preserves partial groups, paper and sequential numbering', () => {
  const draft = applyPreset(createMockDraft(text), 'custom');
  draft.rows = draft.rows.map((row) => ({ ...row, enabled: [41, 43, 45].includes(row.number) }));
  draft.numbering = 'sequential';
  draft.paper = 'B4';
  const request = buildMockRequest(draft, '부분 시험', '기본');
  assert.deepEqual(
    request.slots.map((slot) => slot.number),
    [1, 2, 3],
  );
  assert.deepEqual(
    request.slots.map((slot) => slot.points),
    [2, 2, 2],
  );
  assert.equal(request.settings.paper, 'B4');
  assert.equal(request.settings.startNumber, 1);
});

test('invalid draft never silently changes row identities or source targets', () => {
  const draft = createMockDraft(text);
  assert.ok(validatePassages(createMockDraft('short')).length);
  assert.throws(() => buildMockRequest(createMockDraft('short'), '', '보통'));
  assert.equal(mockDraftSchema.safeParse({ ...draft, rows: draft.rows.slice(1) }).success, false);
  assert.equal(mockDraftSchema.safeParse({ ...draft, activePassageId: 'missing' }).success, false);
  assert.equal(
    mockDraftSchema.safeParse({
      ...draft,
      rows: draft.rows.map((row) => (row.number === 25 ? { ...row, passageId: 'missing' } : row)),
    }).success,
    false,
  );
});

test('official sources deduplicate without losing links and more than4 cannot proceed', () => {
  const draft = createMockDraft(text);
  draft.passages[0].webSources = [
    { title: '직접 쓴 출처 표제', url: 'https://www.ebsi.co.kr/example' },
  ];
  draft.passages.push({ ...draft.passages[0], id: 'p2', label: '둘째 지문' });
  const changed = updateRowPassage(draft, 18, 'p2');
  assert.equal(collectMockSources(changed).length, 1);
  assert.equal(
    buildMockRequest(changed, '', '보통').passages.find((p) => p.id === 'p2')?.provenance?.url,
    'https://www.ebsi.co.kr/example',
  );
  changed.passages[0].webSources = Array.from({ length: 4 }, (_, i) => ({
    title: `직접 쓴 표제${i}`,
    url: `https://www.ebsi.co.kr/source${i}`,
  }));
  assert.throws(() => buildMockRequest(changed, '', '보통'));
});

test('request byte limit applies before submission and unused drafts are not sent', () => {
  const draft = createMockDraft(text);
  draft.passages.push({ ...draft.passages[0], id: 'unused', label: '별도 지문' });
  assert.equal(buildMockRequest(draft, '', '보통').passages.length, 1);
  draft.passages = Array.from({ length: 10 }, (_, i) => ({
    ...draft.passages[0],
    id: `p${i}`,
    text: '한'.repeat(7000) + ' ' + text,
  }));
  draft.activePassageId = 'p0';
  draft.rows = draft.rows.map((row) => ({ ...row, passageId: 'p0' }));
  let linked = draft;
  for (const [i, slot] of mockSlots.filter((slot) => slot.number < 41).entries())
    linked = updateRowPassage(linked, slot.number, `p${i % 10}`);
  linked = updateRowPassage(linked, 41, 'p0');
  linked = updateRowPassage(linked, 43, 'p1');
  assert.throws(() => buildMockRequest(linked, '', '보통'), /크기|200/);
});

test('the full blueprint completes the real Mock pipeline and stays export locked', async () => {
  const input = buildMockRequest(createMockDraft(text), '합성 모의고사', '보통');
  const { schemaVersion: unused, ...request } = input;
  void unused;
  let done = false;
  for await (const event of new MockGenerator().generate(request, {})) {
    if (event.type !== 'done') continue;
    done = true;
    assert.equal(event.partial, false);
    assert.equal(event.exam.questions.length, 28);
    assert.equal(event.exam.groups.length, 2);
    assert.equal(event.exam.generation?.model, 'mock/draft');
    assert.equal(canExportV2(event.exam), false);
  }
  assert.equal(done, true);
});
