'use client';
import { Check, TriangleAlert } from 'lucide-react';
import { reviewStats } from '@/lib/review/model';
import type { Exam } from '@/lib/exam';

export function ReviewSummary({ exam, modifiedIds }: { exam: Exam; modifiedIds: string[] }) {
  const stats = reviewStats(exam, modifiedIds);
  return (
    <section className="review-progress" aria-label="검토 진행 상황">
      <div className="review-progress-counts">
        <strong>
          <Check size={18} /> 검토 {stats.reviewed}/{stats.total}
        </strong>
        <span data-status>
          <TriangleAlert size={18} /> 미확인 경고 {stats.warnings}건
        </span>
        <span data-status>검증 확인 필요 {stats.verification}건</span>
      </div>
      <progress max={stats.total} value={stats.reviewed} aria-label="검토 진행" />
      <div className="review-answer-distribution" aria-label="정답 번호 분포">
        <span>정답 분포</span>
        {stats.answers.map((count, index) => (
          <span key={index}>
            {['①', '②', '③', '④', '⑤'][index]} {count}
          </span>
        ))}
        {!!stats.writing && <span>서술형 {stats.writing}</span>}
      </div>
    </section>
  );
}
