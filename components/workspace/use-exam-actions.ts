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
import { buildMockRequest, collectMockSources } from '@/lib/mock-exam/request';

export function useExamActions(
  draft: ReturnType<typeof useWorkspaceDraft>,
  setSaved: React.Dispatch<React.SetStateAction<Exam[]>>,
) {
  const { signedIn, accountEpoch } = useAccount();
  const router = useRouter();
  const [busyEpoch, setBusy] = useState<number | null>(null);
  const [savingEpoch, setSaving] = useState<number | null>(null);
  const busy = busyEpoch === accountEpoch.current;
  const saving = savingEpoch === accountEpoch.current;
  const [deleting, setDeleting] = useState<Exam | null>(null);
  const { exam, setExam, forgetExam, passage, title, types, difficulty, count, mockDraft } = draft;
  const [notice, setNotice] = useState<{ examId: string; message: string } | null>(null);
  const words = passage.trim() ? passage.trim().split(/\s+/).length : 0;

  function goLogin(loginTarget: 'mock' | 'review' = 'review') {
    clearWorkspaceStorage();
    try {
      if (exam) sessionStorage.setItem('mogo_draft', JSON.stringify(exam));
      sessionStorage.setItem(
        'mogo_form',
        JSON.stringify({
          passage,
          title,
          types,
          difficulty,
          count,
          mock: mockDraft,
          loginTarget,
          ui: draft.ui,
        }),
      );
    } catch {}
    router.push('/login');
  }
  function updateQuestion(id: string, patch: Partial<Question>) {
    if (exam && Object.keys(patch).some((key) => key !== 'reviewed'))
      draft.setReviewPrefs(exam.id, (previous) => ({
        ...previous,
        modifiedIds: [...new Set([...previous.modifiedIds, id])],
      }));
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
    if (busy) return;
    if (!signedIn) {
      goLogin('mock');
      return;
    }
    const epoch = accountEpoch.current;
    setBusy(epoch);
    try {
      const request = buildMockRequest(mockDraft, title, difficulty as '기본' | '보통' | '심화');
      const data = await api('/api/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(request),
      });
      if (epoch !== accountEpoch.current) return;
      const sources = collectMockSources(mockDraft);
      const next = data.exam.generation
        ? { ...data.exam, generation: { ...data.exam.generation, webSources: sources } }
        : data.exam;
      setExam(next);
      draft.setMockDraft((previous) => ({
        ...previous,
        result: {
          examId: next.id,
          expected: request.slots.length,
          generated: next.questions.length,
          failed: Math.max(
            data.failedSlots?.length || 0,
            request.slots.length - next.questions.length,
            0,
          ),
        },
      }));
      setNotice({
        examId: next.id,
        message: data.partial
          ? `${request.slots.length}문항 중 ${next.questions.length}문항만 생성했습니다. 실패 ${data.failedSlots?.length ?? request.slots.length - next.questions.length}문항은 구성표를 확인하고 다시 생성해 주세요.`
          : '합성 예시 문항으로 만든 시험지입니다. 입력 지문의 실제 출제 결과가 아닙니다. 모든 문항과 경고를 확인해 주세요.',
      });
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
      forgetExam(deleting.id);
      setDeleting(null);
      toast.success('시험지를 삭제했습니다.');
    } catch (error) {
      if (epoch === accountEpoch.current) toast.error((error as Error).message);
    }
  }
  return {
    busy,
    saving,
    deleting,
    setDeleting,
    generate,
    save,
    remove,
    updateQuestion,
    goLogin,
    words,
    generationNotice: notice?.examId === exam?.id ? notice?.message || '' : '',
  };
}
