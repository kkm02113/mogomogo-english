'use client';

import { useCallback, useState, type SetStateAction } from 'react';
import type { Exam } from '@/lib/exam';

type ExamDraftState = { exam: Exam | null; examDrafts: Record<string, Exam> };

export function useExamDrafts() {
  const [state, setState] = useState<ExamDraftState>({ exam: null, examDrafts: {} });
  const setExam = useCallback((update: SetStateAction<Exam | null>) => {
    setState((previous) => {
      const exam = typeof update === 'function' ? update(previous.exam) : update;
      return {
        exam,
        examDrafts: exam ? { ...previous.examDrafts, [exam.id]: exam } : previous.examDrafts,
      };
    });
  }, []);
  const restoreExams = useCallback((exam: Exam | null, examDrafts: Record<string, Exam>) => {
    setState({ exam, examDrafts: exam ? { ...examDrafts, [exam.id]: exam } : examDrafts });
  }, []);
  const forgetExam = useCallback((id: string) => {
    setState((previous) => {
      const examDrafts = { ...previous.examDrafts };
      delete examDrafts[id];
      return { exam: previous.exam?.id === id ? null : previous.exam, examDrafts };
    });
  }, []);
  return { ...state, setExam, restoreExams, forgetExam };
}
