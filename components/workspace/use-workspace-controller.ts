'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import { createSampleExam } from '@/lib/sample';
import { validQuestion, type Exam } from '@/lib/exam';
import { useAccount } from './account-provider';
import { api } from './api';
import { examPath, pathView, viewPaths, type ViewName } from './routes';
import { useWorkspaceDraft } from './use-workspace-draft';
import { useExamActions } from './use-exam-actions';
import { useModePreference } from './mode-preference';
import { listPreviewExams } from '@/lib/preview/browser-store';

export function useWorkspaceController() {
  const account = useAccount();
  const { accountEpoch, signedIn, loaded, passageSession, preview } = account;
  const router = useRouter();
  const pathname = usePathname();
  const lastMode = useModePreference(pathname);
  const view = pathView(pathname);
  const draft = useWorkspaceDraft();
  const { exam, setExam, setWebSources } = draft;
  const [saved, setSaved] = useState<Exam[]>([]);
  const [savedLoaded, setSavedLoaded] = useState(false);
  const [savedError, setSavedError] = useState('');
  const [savedAttempt, setSavedAttempt] = useState(0);
  const retrySaved = () => setSavedAttempt((value) => value + 1);
  const [referenceNames, setReferenceNames] = useState<Record<string, string>>({});
  const actions = useExamActions(draft, setSaved);
  function openExam(next: Exam) {
    setExam(Object.hasOwn(draft.examDrafts, next.id) ? draft.examDrafts[next.id] : next);
    router.push(examPath(next.id));
  }
  const setView = (next: ViewName) =>
    router.push(
      next === 'review' && exam
        ? examPath(exam.id)
        : viewPaths[next as keyof typeof viewPaths] || '/',
    );
  const setPreview = (open: boolean) => {
    if (exam) router.push(examPath(exam.id) + (open ? '/print' : ''));
  };
  const loadSample = useCallback(() => {
    const sample = createSampleExam();
    setWebSources([]);
    setExam(sample);
    router.push(examPath(sample.id));
    window.scrollTo({ top: 0 });
  }, [router, setExam, setWebSources]);

  useEffect(() => {
    if (!loaded) return;
    let active = true;
    const epoch = accountEpoch.current;
    if (!signedIn) {
      queueMicrotask(() => {
        if (active) setSavedLoaded(true);
      });
      return () => {
        active = false;
      };
    }
    queueMicrotask(() => {
      if (!active || epoch !== accountEpoch.current) return;
      setSavedLoaded(false);
      setSavedError('');
    });
    Promise.resolve()
      .then(() => (preview ? { exams: listPreviewExams() } : api('/api/exams')))
      .then((data) => {
        if (active && epoch === accountEpoch.current) setSaved(data.exams);
      })
      .catch(() => {
        if (active && epoch === accountEpoch.current)
          setSavedError('시험지 목록을 불러오지 못했습니다. 다시 시도해 주세요.');
      })
      .finally(() => {
        if (active && epoch === accountEpoch.current) setSavedLoaded(true);
      });
    return () => {
      active = false;
    };
  }, [loaded, signedIn, accountEpoch, passageSession, savedAttempt, preview]);

  useEffect(() => {
    if (!signedIn || view !== 'review' || !exam?.generation) return;
    let active = true;
    const epoch = accountEpoch.current;
    fetch('/api/references')
      .then(
        (response) =>
          response.json() as Promise<{ documents?: { id: string; filename: string }[] }>,
      )
      .then((data) => {
        if (active && epoch === accountEpoch.current)
          setReferenceNames(
            Object.fromEntries((data.documents || []).map((item) => [item.id, item.filename])),
          );
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [signedIn, view, exam?.generation, accountEpoch]);

  useEffect(() => {
    const context = (
      document as unknown as {
        modelContext?: { registerTool: (tool: unknown, options: unknown) => void };
      }
    ).modelContext;
    if (!context?.registerTool) return;
    const lifecycle = new AbortController();
    try {
      Promise.resolve(
        context.registerTool(
          {
            name: 'open_sample_exam',
            description:
              '미리 작성된 예시 시험지를 검토 화면에 엽니다. 저장하거나 AI를 호출하지 않습니다.',
            inputSchema: { type: 'object', properties: {}, additionalProperties: false },
            annotations: { readOnlyHint: false },
            execute: (input: unknown) => {
              if (!input || typeof input !== 'object' || Object.keys(input).length)
                throw new Error('입력값은 빈 객체여야 합니다.');
              loadSample();
              return { opened: true, sample: true, questionCount: 6 };
            },
          },
          { signal: lifecycle.signal },
        ),
      ).catch(() => {});
    } catch {}
    return () => lifecycle.abort();
  }, [loadSample]);

  const reviewed =
    exam?.questions.filter((question) => question.reviewed && validQuestion(question)).length || 0;
  return {
    ...draft,
    openExam,
    ...actions,
    view,
    setView,
    saved,
    savedLoaded,
    savedError,
    retrySaved,
    referenceNames,
    lastMode,
    preview: pathname.endsWith('/print'),
    setPreview,
    loadSample,
    reviewed,
  };
}
