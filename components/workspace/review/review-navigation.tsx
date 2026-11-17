'use client';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import type { Exam, Question } from '@/lib/exam';
export function ReviewNavigation({
  exam,
  current,
  ids,
  selectedIds,
  previousId,
  nextId,
  onSelect,
}: {
  exam: Exam;
  current?: Question;
  ids: string[];
  selectedIds: string[];
  previousId: string | null;
  nextId: string | null;
  onSelect: (id: string) => void;
}) {
  return (
    <div className="review-question-nav">
      <Button
        variant="outline"
        disabled={!previousId}
        onClick={() => {
          if (previousId) onSelect(previousId);
        }}
        aria-label="이전 문항"
      >
        <ArrowLeft size={18} />
      </Button>
      <label>
        문항 이동
        <select
          aria-label="문항 이동"
          value={current?.id || ''}
          onChange={(e) => onSelect(e.target.value)}
        >
          {!current && <option value="">조건에 맞는 문항 없음</option>}
          {exam.questions
            .filter((q) => ids.includes(q.id) || q.id === current?.id)
            .map((q) => (
              <option key={q.id} value={q.id}>
                {q.number ?? exam.questions.indexOf(q) + 1}번
                {!ids.includes(q.id) ? ' · 현재 검토 문항' : ''}
              </option>
            ))}
        </select>
      </label>
      <Button
        variant="outline"
        disabled={!nextId}
        onClick={() => {
          if (nextId) onSelect(nextId);
        }}
        aria-label="다음 문항"
      >
        <ArrowRight size={18} />
      </Button>
      <span className="review-filter-count" role="status">
        조건 {ids.length}문항 · 선택 {selectedIds.length}문항
      </span>
    </div>
  );
}
