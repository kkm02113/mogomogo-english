'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { toExamV2, type Exam, type Question } from '@/lib/exam';
import { useAccount } from './account-provider';
import { api } from './api';
import { clearWorkspaceStorage } from './draft-storage';
import { examPath } from './routes';
import type { useWorkspaceDraft } from './use-workspace-draft';

export function useExamActions(
  draft: ReturnType<typeof useWorkspaceDraft>,
  setSaved: React.Dispatch<React.SetStateAction<Exam[]>>,
) {
  const { ready, signedIn, accountEpoch } = useAccount();
  const router = useRouter();
  const [busyEpoch, setBusy] = useState<number | null>(null);
  const [savingEpoch, setSaving] = useState<number | null>(null);
  const busy = busyEpoch === accountEpoch.current;
  const saving = savingEpoch === accountEpoch.current;
  const [deleting, setDeleting] = useState<Exam | null>(null);
  const { exam, setExam, passage, title, types, difficulty, count, webSources } = draft;
  const words = passage.trim() ? passage.trim().split(/\s+/).length : 0;

  function goLogin() {
    clearWorkspaceStorage();
    try {
      if (exam) sessionStorage.setItem('mogo_draft', JSON.stringify(exam));
      sessionStorage.setItem(
        'mogo_form',
        JSON.stringify({ passage, title, types, difficulty, count }),
      );
    } catch {}
    router.push('/login');
  }
  function updateQuestion(id: string, patch: Partial<Question>) {
    setExam((previous) =>
      previous
        ? {
            ...previous,
            questions: previous.questions.map((question) =>
              question.id === id
                ? { ...question, ...patch, reviewed: patch.reviewed ?? false }
                : question,
            ),
            qualityWarnings: previous.qualityWarnings?.map((warning) =>
              warning.questionId === id ? { ...warning, acknowledgedAt: null } : warning,
            ),
          }
        : previous,
    );
  }
  async function generate() {
    if (!ready) {
      toast.info('AI 연결 전입니다. 예시 시험지로 편집과 PDF를 먼저 체험해 보세요.');
      return;
    }
    if (!signedIn) {
      goLogin();
      return;
    }
    if (words < 50 || !types.length || types.length > Number(count)) {
      toast.error('50단어 이상의 지문과 문항 수 이하의 유형을 선택해 주세요.');
      return;
    }
    const epoch = accountEpoch.current;
    setBusy(epoch);
    try {
      const data = await api('/api/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          passage,
          title,
          types,
          difficulty,
          count: Number(count),
          webSources,
        }),
      });
      if (epoch !== accountEpoch.current) return;
      setExam(data.exam);
      router.push(examPath(data.exam.id));
      window.scrollTo({ top: 0 });
    } catch (error) {
      if (epoch === accountEpoch.current) toast.error((error as Error).message);
    } finally {
      if (epoch === accountEpoch.current) setBusy(null);
    }
  }
  async function save() {
    if (!exam) return;
    if (!signedIn) {
      goLogin();
      return;
    }
    const epoch = accountEpoch.current;
    setSaving(epoch);
    try {
      await api('/api/exams', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ exam: toExamV2(exam) }),
      });
      if (epoch !== accountEpoch.current) return;
      setSaved((previous) => [exam, ...previous.filter((item) => item.id !== exam.id)]);
      toast.success('내 시험지에 저장했습니다.');
    } catch (error) {
      if (epoch === accountEpoch.current) toast.error((error as Error).message);
    } finally {
      if (epoch === accountEpoch.current) setSaving(null);
    }
  }
  async function remove() {
    if (!deleting) return;
    const epoch = accountEpoch.current;
    try {
      await api('/api/exams?id=' + encodeURIComponent(deleting.id), { method: 'DELETE' });
      if (epoch !== accountEpoch.current) return;
      setSaved((previous) => previous.filter((item) => item.id !== deleting.id));
      setExam((previous) => (previous?.id === deleting.id ? null : previous));
      setDeleting(null);
      toast.success('시험지를 삭제했습니다.');
    } catch (error) {
      if (epoch === accountEpoch.current) toast.error((error as Error).message);
    }
  }
  return { busy, saving, deleting, setDeleting, generate, save, remove, updateQuestion, words };
}
