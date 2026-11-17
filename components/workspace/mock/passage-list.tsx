'use client';
import { Plus, Trash2, Info } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useWorkspace } from '../workspace-provider';

export function MockPassageList() {
  const { mockDraft, setMockDraft, activePassage, patchActive, addMockPassage, removeMockPassage } =
    useWorkspace();
  const words = activePassage.text.trim().split(/\s+/).filter(Boolean).length;
  return (
    <section className="mock-passages">
      <div className="mock-section-heading">
        <h2 id="mock-step-heading" tabIndex={-1}>
          지문 준비
        </h2>
        <Button
          variant="outline"
          disabled={mockDraft.passages.length >= 28}
          onClick={addMockPassage}
        >
          <Plus size={18} /> 지문 추가
        </Button>
      </div>
      <p>
        지문마다 내용을 확인하고 이름을 붙이세요. 구성표에서 여러 문항에 같은 지문을 연결할 수
        있습니다.
      </p>
      <div className="mock-passage-tabs" role="group" aria-label="준비한 지문">
        {mockDraft.passages.map((passage, index) => (
          <button
            key={passage.id}
            type="button"
            aria-pressed={passage.id === activePassage.id}
            aria-label={`지문 ${index + 1} 편집`}
            onClick={() => setMockDraft((draft) => ({ ...draft, activePassageId: passage.id }))}
          >
            <strong>{passage.label || `지문 ${index + 1}`}</strong>
            <span>{passage.text.trim().split(/\s+/).filter(Boolean).length}단어</span>
          </button>
        ))}
      </div>
      <div className="mock-passage-name">
        <label htmlFor="mock-passage-name">지문 이름</label>
        <input
          id="mock-passage-name"
          value={activePassage.label}
          maxLength={160}
          onChange={(event) => patchActive({ label: event.target.value })}
        />
        <Button
          variant="ghost"
          disabled={mockDraft.passages.length === 1}
          onClick={() => {
            if (confirm('이 지문을 삭제할까요? 연결된 문항은 다른 지문을 다시 선택해야 합니다.'))
              removeMockPassage(activePassage.id);
          }}
        >
          <Trash2 size={18} /> 현재 지문 삭제
        </Button>
      </div>
      {words > 500 && (
        <p className="mock-feedback" role="status">
          <Info size={18} /> 긴 지문입니다. 사용할 문단과 분량을 확인해 주세요.
        </p>
      )}
    </section>
  );
}
