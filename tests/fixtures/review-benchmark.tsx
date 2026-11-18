import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { ReviewWorkbench } from '../../components/workspace/review/review-workbench';
import { createSampleExam } from '../../lib/sample';
import { createReviewPrefs } from '../../lib/review/state';

// UI-only harness. Never passed to canonical parsers, storage, API or PDF export.
function Benchmark() {
  const [exam, setExam] = useState(() => {
    const sample = createSampleExam();
    return {
      ...sample,
      title: '직접 쓴 150문항 UI 측정',
      questions: Array.from({ length: 150 }, (_, index) => ({
        ...sample.questions[index % sample.questions.length],
        id: `00000000-0000-4000-8000-${String(index + 1).padStart(12, '0')}`,
        number: index + 1,
        reviewed: false,
      })),
    };
  });
  const [prefs, setPrefs] = useState(() => ({
    ...createReviewPrefs(),
    modifiedIds: exam.questions.filter((_, i) => i % 5 === 0).map((q) => q.id),
  }));
  return (
    <div className="workspace-app">
      <main className="workspace">
        <h1>150문항 UI 반응 측정</h1>
        <p>합성 데이터 · 필터와 문항 이동 측정 전용 · 저장·출력 미지원</p>
        <ReviewWorkbench
          exam={exam}
          prefs={prefs}
          onPrefs={(patch) => setPrefs((previous) => ({ ...previous, ...patch }))}
          onUpdate={(id, patch) =>
            setExam((previous) => ({
              ...previous,
              questions: previous.questions.map((q) => (q.id === id ? { ...q, ...patch } : q)),
            }))
          }
          onAcknowledge={() => {}}
          onBulkReview={() => {}}
          onDelete={() => {}}
          onRegenerate={() => {}}
          onCopy={() => {}}
          onOutput={() => {}}
          busy={false}
          canOutput={false}
        />
      </main>
    </div>
  );
}
createRoot(document.getElementById('root')!).render(<Benchmark />);
