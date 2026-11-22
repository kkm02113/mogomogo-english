'use client';
import { typeLabel, type Exam } from '@/lib/exam';
import { passageKey, reviewTypeKey } from '@/lib/review/model';
import type { ReviewPrefs } from '@/lib/review/state';

export function ReviewFilters({
  exam,
  prefs,
  onChange,
}: {
  exam: Exam;
  prefs: ReviewPrefs;
  onChange: (patch: Partial<ReviewPrefs>) => void;
}) {
  const types = [...new Set(exam.questions.map(reviewTypeKey))];
  const passages = [...new Set(exam.questions.map(passageKey))];
  return (
    <div className="review-filters">
      <label>
        검토 상태
        <select
          aria-label="검토 상태"
          value={prefs.status}
          onChange={(e) => onChange({ status: e.target.value as ReviewPrefs['status'] })}
        >
          <option value="all">전체</option>
          <option value="unreviewed">미검토</option>
          <option value="warnings">경고</option>
          <option value="verification">검증 확인 필요</option>
          <option value="modified">수정됨</option>
        </select>
      </label>
      <label>
        문항 유형
        <select
          aria-label="문항 유형"
          value={prefs.type}
          onChange={(e) => onChange({ type: e.target.value })}
        >
          <option value="all">모든 유형</option>
          {types.map((type) => (
            <option key={type} value={type}>
              {type === 'short-answer'
                ? '단답형'
                : type === 'written-response'
                  ? '서술형'
                  : typeLabel(type)}
            </option>
          ))}
        </select>
      </label>
      <label>
        연결 지문
        <select
          aria-label="연결 지문"
          value={prefs.passageId}
          onChange={(e) => onChange({ passageId: e.target.value })}
        >
          <option value="all">모든 지문</option>
          {passages.map((id, index) => (
            <option key={id} value={id}>
              지문 {index + 1}
            </option>
          ))}
        </select>
      </label>
    </div>
  );
}
