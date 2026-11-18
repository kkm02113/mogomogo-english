'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import type { QuestionType } from '@/lib/exam';
import { useAccount } from './account-provider';
import { readLoginDraft, readWorkspaceStorage, type WorkspaceSnapshot } from './draft-storage';
import { useWorkspaceStorage } from './use-workspace-storage';
import {
  createReviewPrefs,
  createWorkspaceUi,
  type WorkspaceUi,
  type ReviewPrefs,
  type PrintPrefs,
} from '@/lib/review/state';
import { examPath } from './routes';
import { useExamDrafts } from './use-exam-drafts';
import { useMockDraft } from './mock/use-mock-draft';
import { applyPreset, createMockDraft } from '@/lib/mock-exam/draft';

export function useWorkspaceDraft() {
  const { loaded, connected, signedIn, email, accountEpoch, passageSession } = useAccount();
  const router = useRouter();
  const mock = useMockDraft();
  const { mockDraft, setMockDraft, passage, passageFile, webSources } = mock;
  const [title, setTitle] = useState('');
  const [types, setTypes] = useState<QuestionType[]>(['order', 'grammar', 'topic']);
  const [difficulty, setDifficulty] = useState('보통');
  const [count, setCount] = useState('5');
  const [ui, setUi] = useState<WorkspaceUi>(createWorkspaceUi);
  const setReviewPrefs = useCallback(
    (id: string, patch: Partial<ReviewPrefs> | ((prefs: ReviewPrefs) => ReviewPrefs)) => {
      setUi((previous) => {
        const current = previous.review[id] || createReviewPrefs();
        const next = typeof patch === 'function' ? patch(current) : { ...current, ...patch };
        return { ...previous, review: { ...previous.review, [id]: next } };
      });
    },
    [],
  );
  const setPrintPrefs = useCallback((id: string, value: PrintPrefs) => {
    setUi((previous) => ({ ...previous, print: { ...previous.print, [id]: value } }));
  }, []);
  const { exam, examDrafts, setExam, restoreExams, forgetExam } = useExamDrafts();
  const [hydrated, setHydrated] = useState(false);
  const restored = useRef(false);
  const owner = signedIn ? email : null;

  useEffect(() => {
    if (!loaded || restored.current) return;
    restored.current = true;
    const epoch = accountEpoch.current;
    queueMicrotask(() => {
      if (epoch !== accountEpoch.current) return;
      if (!connected || (signedIn && !email)) {
        setHydrated(true);
        return;
      }
      const snapshot = readWorkspaceStorage(owner);
      const login = readLoginDraft();
      const form = login.form || snapshot?.form;
      setUi(login.form?.ui || snapshot?.ui || createWorkspaceUi());
      const nextMock =
        form?.mock ||
        (form?.passage.trim()
          ? { ...applyPreset(createMockDraft(form.passage), 'custom'), migratedLegacy: true }
          : createMockDraft());
      if (!form?.mock) {
        nextMock.passages[0].sourceName = snapshot?.passageFile || '';
        nextMock.passages[0].webSources = (snapshot?.webSources || []).slice(0, 4);
      }
      setMockDraft(nextMock);
      if (form) {
        setTitle(form.title);
        setTypes(form.types);
        setDifficulty(form.difficulty);
        setCount(form.count);
      }
      restoreExams(login.exam || snapshot?.exam || null, snapshot?.examDrafts || {});
      setHydrated(true);
      if (login.form?.loginTarget === 'mock')
        router.replace(`/mock/new?step=${login.form.mock?.step || 'passages'}`);
      else if (login.exam) router.replace(examPath(login.exam.id));
    });
  }, [loaded, connected, signedIn, email, owner, accountEpoch, router, restoreExams, setMockDraft]);

  const snapshot = useMemo<WorkspaceSnapshot | null>(() => {
    if (!hydrated || !connected || (signedIn && !email)) return null;
    return {
      version: 1,
      owner,
      form: {
        passage,
        title,
        types,
        difficulty: difficulty as '기본' | '보통' | '심화',
        count: count as '3' | '5' | '10',
        mock: mockDraft,
      },
      passageFile,
      webSources,
      exam,
      examDrafts,
      ui,
    };
  }, [
    hydrated,
    connected,
    signedIn,
    email,
    owner,
    passage,
    title,
    types,
    difficulty,
    count,
    passageFile,
    webSources,
    exam,
    examDrafts,
    mockDraft,
    ui,
  ]);
  const { status: storageStatus, suspend: suspendStorage } = useWorkspaceStorage(
    snapshot,
    accountEpoch,
    passageSession,
  );

  return {
    ...mock,
    title,
    setTitle,
    types,
    setTypes,
    difficulty,
    setDifficulty,
    count,
    setCount,
    exam,
    setExam,
    examDrafts,
    forgetExam,
    hydrated,
    ui,
    setReviewPrefs,
    setPrintPrefs,
    storageStatus,
    suspendStorage,
  };
}
