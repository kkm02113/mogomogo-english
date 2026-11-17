'use client';
import { mockSlots } from '@/lib/mock-exam/catalog';
import { applyPreset, updateRowPassage, type MockPreset } from '@/lib/mock-exam/draft';
import { useWorkspace } from '../workspace-provider';

export function MockBlueprintScreen() {
  const { mockDraft, setMockDraft, count } = useWorkspace();
  const selected = mockDraft.rows.filter((row) => row.enabled);
  const presets: { id: MockPreset; label: string }[] = [
    { id: 'full', label: '독해 전체 (지원 25/28)' },
    { id: 'hard', label: '고난도 (빈칸·순서·삽입)' },
    { id: 'custom', label: '직접 고르기' },
  ];
  return (
    <section className="mock-blueprint">
      <h2 id="mock-step-heading" tabIndex={-1}>
        문항 구성표
      </h2>
      <p>
        번호마다 문항을 선택하고 지문과 배점을 확인하세요. 장문 묶음의 지문 연결은 함께 바뀝니다.
      </p>
      {mockDraft.migratedLegacy && (
        <p className="mock-feedback" role="status">
          이전 {count}문항 작성 초안의 지문을 복원했습니다. 새 구성표에서 문항을 다시 선택해 주세요.
        </p>
      )}
      <div className="mock-presets" role="group" aria-label="구성표 프리셋">
        {presets.map((preset) => (
          <button
            type="button"
            key={preset.id}
            aria-pressed={mockDraft.preset === preset.id}
            onClick={() => setMockDraft((draft) => applyPreset(draft, preset.id))}
          >
            {preset.label}
          </button>
        ))}
      </div>
      <p className="mock-count" role="status" data-status>
        선택 {selected.length}문항 · {selected.reduce((sum, row) => sum + row.points, 0)}점
      </p>
      <p className="mock-help">
        25번 도표와 27·28번 안내문은 지원 예정입니다. 현재 독해 전체는 25문항이며, 28문항 전체로
        생성되지 않습니다.
      </p>
      <div className="mock-blueprint-header" aria-hidden="true">
        <span>선택</span>
        <span>유형</span>
        <span>연결 지문</span>
        <span>배점</span>
      </div>
      <div className="mock-blueprint-rows">
        {mockDraft.rows.map((row) => {
          const slot = mockSlots.find((item) => item.number === row.number)!;
          const unavailable = !slot.typeId;
          return (
            <div
              data-blueprint-row={row.number}
              key={row.number}
              className={`mock-blueprint-row${unavailable ? ' is-unavailable' : ''}`}
            >
              <label className="mock-row-number">
                <input
                  type="checkbox"
                  aria-label={`${row.number}번 선택`}
                  checked={row.enabled}
                  disabled={unavailable}
                  onChange={(event) =>
                    setMockDraft((draft) => ({
                      ...draft,
                      preset: 'custom',
                      migratedLegacy: false,
                      rows: draft.rows.map((item) =>
                        item.number === row.number
                          ? { ...item, enabled: event.target.checked }
                          : item,
                      ),
                    }))
                  }
                />
                {row.number}번
              </label>
              <div className="mock-row-type">
                <strong>{slot.label}</strong>
                <span>
                  {unavailable
                    ? '지원 예정'
                    : slot.group
                      ? row.number < 43
                        ? '41~42번 지문 공유'
                        : '43~45번 지문 공유'
                      : '개별 지문 연결'}
                </span>
              </div>
              <label className="mock-row-passage">
                <span>연결 지문</span>
                <select
                  aria-label={`${row.number}번 지문`}
                  value={row.passageId}
                  disabled={!row.enabled || unavailable}
                  onChange={(event) =>
                    setMockDraft((draft) => updateRowPassage(draft, row.number, event.target.value))
                  }
                >
                  <option value="">지문 선택</option>
                  {mockDraft.passages.map((passage, index) => (
                    <option key={passage.id} value={passage.id}>
                      {passage.label || `지문 ${index + 1}`}
                    </option>
                  ))}
                </select>
              </label>
              <label className="mock-row-points">
                <span>배점</span>
                <select
                  aria-label={`${row.number}번 배점`}
                  value={row.points}
                  disabled={!row.enabled || unavailable}
                  onChange={(event) =>
                    setMockDraft((draft) => ({
                      ...draft,
                      preset: 'custom',
                      rows: draft.rows.map((item) =>
                        item.number === row.number
                          ? { ...item, points: Number(event.target.value) as 2 | 3 }
                          : item,
                      ),
                    }))
                  }
                >
                  <option value="2">2점</option>
                  <option value="3">3점</option>
                </select>
              </label>
            </div>
          );
        })}
      </div>
    </section>
  );
}
