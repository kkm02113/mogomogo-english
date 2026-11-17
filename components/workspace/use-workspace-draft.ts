'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import type { QuestionType } from '@/lib/exam';
import { useAccount } from './account-provider';
import { readLoginDraft, readWorkspaceStorage, writeWorkspaceStorage } from './draft-storage';
import { examPath } from './routes';
import { useExamDrafts } from './use-exam-drafts';

export function useWorkspaceDraft() {
  const { loaded, connected, signedIn, email, accountEpoch } = useAccount();
  const router = useRouter();
  const [passage, setPassage] = useState('');
  const [passageFile, setPassageFile] = useState('');
  const [webSources, setWebSources] = useState<{ title: string; url: string }[]>([]);
  const [title, setTitle] = useState('');
  const [types, setTypes] = useState<QuestionType[]>(['order', 'grammar', 'topic']);
  const [difficulty, setDifficulty] = useState('보통');
  const [count, setCount] = useState('5');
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
      if (form) {
        setPassage(form.passage);
        setTitle(form.title);
        setTypes(form.types);
        setDifficulty(form.difficulty);
        setCount(form.count);
      }
      setPassageFile(snapshot?.passageFile || '');
      setWebSources(snapshot?.webSources || []);
      restoreExams(login.exam || snapshot?.exam || null, snapshot?.examDrafts || {});
      setHydrated(true);
      if (login.exam) router.replace(examPath(login.exam.id));
    });
  }, [loaded, connected, signedIn, email, owner, accountEpoch, router, restoreExams]);

  useEffect(() => {
    if (!hydrated || !connected || (signedIn && !email)) return;
    writeWorkspaceStorage({
      version: 1,
      owner,
      form: {
        passage,
        title,
        types,
        difficulty: difficulty as '기본' | '보통' | '심화',
        count: count as '3' | '5' | '10',
      },
      passageFile,
      webSources,
      exam,
      examDrafts,
    });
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
  ]);

  return {
    passage,
    setPassage,
    passageFile,
    setPassageFile,
    webSources,
    setWebSources,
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
  };
}
