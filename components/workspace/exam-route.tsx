'use client';

import { useEffect } from 'react';
import { useParams, usePathname } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { useWorkspace } from './workspace-provider';
import { ReviewScreen } from './review-screen';
import { PrintScreen } from '@/components/print/print-screen';
import { SavedError } from './saved-error';

export function ExamRoute() {
  const pathname = usePathname();
  const { id } = useParams<{ id: string }>();
  const { exam, examDrafts, setExam, saved, savedLoaded, savedError, hydrated, setView } =
    useWorkspace();
  useEffect(() => {
    if (!hydrated || exam?.id === id) return;
    const found = Object.hasOwn(examDrafts, id)
      ? examDrafts[id]
      : saved.find((item) => item.id === id);
    if (!found) return;
    let active = true;
    queueMicrotask(() => {
      if (active) setExam(found);
    });
    return () => {
      active = false;
    };
  }, [id, exam?.id, examDrafts, hydrated, saved, setExam]);

  if (!hydrated || (!savedLoaded && exam?.id !== id))
    return <p role="status">시험지를 불러오고 있습니다.</p>;
  if (exam?.id !== id && savedError) return <SavedError />;
  if (exam?.id !== id)
    return (
      <div className="empty-state">
        <h1>시험지를 찾을 수 없습니다.</h1>
        <Button onClick={() => setView('saved')}>내 시험지로</Button>
      </div>
    );
  return pathname.endsWith('/print') ? (
    <PrintScreen key={exam.id} exam={exam} />
  ) : (
    <ReviewScreen key={exam.id} />
  );
}
