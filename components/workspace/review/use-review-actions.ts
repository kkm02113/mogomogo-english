'use client';
import { useLayoutEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { validQuestion, type Question } from '@/lib/exam';
import { ZodError } from 'zod';
import { eligibleReviewIds, filterQuestions } from '@/lib/review/model';
import { deleteQuestions } from '@/lib/review/mutations';
import { buildRegenerationRequest, mergeRegeneration } from '@/lib/review/regeneration';
import { useAccount } from '../account-provider';
import { useWorkspace } from '../workspace-provider';
import { api } from '../api';

export function useReviewActions() {
  const { exam, setExam, setReviewPrefs, ui, goLogin } = useWorkspace();
  const { accountEpoch, signedIn } = useAccount();
  const alive = useRef(true);
  const latest = useRef(exam);
  const pending = useRef<{ epoch: number } | null>(null);
  const [busyEpoch, setBusyEpoch] = useState<number | null>(null);
  const busy = busyEpoch === accountEpoch.current;
  useLayoutEffect(() => {
    latest.current = exam;
  }, [exam]);
  useLayoutEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);
  function reviewMany(ids: string[]) {
    if (!exam || pending.current?.epoch === accountEpoch.current) return;
    const eligible = new Set(eligibleReviewIds(exam, ids, ui.review[exam.id]?.modifiedIds));
    setExam((previous) =>
      previous?.id === exam.id
        ? {
            ...previous,
            questions: previous.questions.map((q) =>
              eligible.has(q.id) ? { ...q, reviewed: true } : q,
            ),
          }
        : previous,
    );
  }
  function acknowledge(id: string) {
    if (!exam || pending.current?.epoch === accountEpoch.current) return;
    setExam((previous) => {
      if (previous?.id !== exam.id) return previous;
      const warning = previous.qualityWarnings?.find((w) => w.id === id);
      const question = previous.questions.find((q) => q.id === warning?.questionId);
      if (!question?.reviewed || !validQuestion(question)) return previous;
      return {
        ...previous,
        qualityWarnings: previous.qualityWarnings?.map((w) =>
          w.id === id ? { ...w, acknowledgedAt: new Date().toISOString() } : w,
        ),
      };
    });
  }
  function removeQuestions(ids: string[]) {
    if (!exam || pending.current?.epoch === accountEpoch.current) return;
    try {
      const next = deleteQuestions(exam, ids);
      setExam((previous) => (previous === exam ? next : previous));
      const remaining = new Set(next.questions.map((q) => q.id));
      setReviewPrefs(exam.id, (prefs) => ({
        ...prefs,
        activeId: remaining.has(prefs.activeId)
          ? prefs.activeId
          : filterQuestions(next, prefs)[0]?.id || '',
        selectedIds: [],
        modifiedIds: prefs.modifiedIds.filter((id) => remaining.has(id)),
      }));
    } catch (error) {
      toast.error((error as Error).message);
    }
  }
  async function regenerate(ids: string[]) {
    if (!exam || pending.current?.epoch === accountEpoch.current) return;
    if (!signedIn) {
      goLogin();
      return;
    }
    const epoch = accountEpoch.current;
    const base = exam;
    const operation = { epoch };
    pending.current = operation;
    setBusyEpoch(epoch);
    try {
      const request = buildRegenerationRequest(base, ids);
      const data = await api('/api/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(request),
      });
      if (!alive.current || epoch !== accountEpoch.current) return;
      if (latest.current !== base) {
        toast.info('시험지가 바뀌어 도착한 결과를 적용하지 않았습니다.');
        return;
      }
      if (data.partial)
        throw new Error('선택한 묶음이 모두 생성되지 않아 원래 문항을 유지했습니다.');
      const next = mergeRegeneration(base, data.exam, ids);
      setExam((previous) =>
        previous === base && alive.current && epoch === accountEpoch.current ? next : previous,
      );
      setReviewPrefs(base.id, (prefs) => ({
        ...prefs,
        modifiedIds: [...new Set([...prefs.modifiedIds, ...request.slots.map((slot) => slot.id)])],
        selectedIds: [],
      }));
      toast.info('합성 예시 문항을 확인하고 문항 검토와 경고 확인을 다시 진행해 주세요.');
    } catch (error) {
      if (alive.current && epoch === accountEpoch.current)
        toast.error(
          error instanceof ZodError
            ? '빈 항목과 문항 형식을 먼저 확인해 주세요.'
            : (error as Error).message || '다시 만들지 못했습니다.',
        );
    } finally {
      if (pending.current === operation) pending.current = null;
      if (alive.current) setBusyEpoch((previous) => (previous === epoch ? null : previous));
    }
  }
  async function copy(question: Question) {
    const epoch = accountEpoch.current;
    try {
      await navigator.clipboard.writeText(
        [
          question.prompt,
          question.passage,
          ...question.choices.map(
            (choice, index) => `${['①', '②', '③', '④', '⑤'][index]} ${choice}`,
          ),
          `정답: ${question.answer}`,
          question.explanation,
          question.evidence,
        ].join('\n\n'),
      );
      if (alive.current && epoch === accountEpoch.current) toast.info('문항을 복사했습니다.');
    } catch {
      if (alive.current && epoch === accountEpoch.current)
        toast.info('브라우저의 복사 권한을 확인해 주세요.');
    }
  }
  return { busy, reviewMany, acknowledge, removeQuestions, regenerate, copy };
}
