'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import type { ExamV2 } from '@/lib/domain/exam-v2';
import {
  createSchoolAssessmentExam,
  maxSchoolAssessmentBytes,
  maxSchoolAssessmentQuestions,
  maxSchoolAssessmentQuestionsPerPassage,
  parseSchoolAssessment,
  type SchoolAssessmentBundle,
} from '@/lib/school/assessment';
import { useAccount } from '../account-provider';

type FileRead = { session: number; epoch: number } & (
  | { status: 'reading' }
  | { status: 'ready'; bundle: SchoolAssessmentBundle }
  | { status: 'error'; message: string }
);

export function SchoolAssessmentImport({
  disabled,
  onOpen,
}: {
  disabled: boolean;
  onOpen: (exam: ExamV2) => void;
}) {
  const { signedIn, accountEpoch, passageSession } = useAccount();
  const id = useId();
  const revision = useRef(0);
  const [selection, setSelection] = useState<FileRead>();
  const [confirmed, setConfirmed] = useState(false);
  const current = selection?.session === passageSession ? selection : undefined;
  const bundle = current?.status === 'ready' ? current.bundle : undefined;
  const questionCount = bundle?.passages.reduce(
    (sum, passage) => sum + passage.questions.length,
    0,
  );

  useEffect(() => {
    return () => {
      revision.current += 1;
    };
  }, []);

  async function readFile(file: File) {
    if (disabled || !signedIn) return;
    const readRevision = ++revision.current;
    const context = { session: passageSession, epoch: accountEpoch.current };
    const isCurrent = () =>
      revision.current === readRevision && accountEpoch.current === context.epoch;
    const fail = (message: string) => {
      if (isCurrent()) setSelection({ ...context, status: 'error', message });
    };
    setConfirmed(false);

    if (!/\.json$/i.test(file.name) || file.size === 0 || file.size > maxSchoolAssessmentBytes) {
      fail('256 KiB 이하의 JSON 문항 파일을 선택해 주세요.');
      return;
    }

    setSelection({ ...context, status: 'reading' });
    let text: string;
    try {
      text = await file.text();
    } catch {
      fail('문항 파일을 읽을 수 없습니다. 파일을 다시 선택해 주세요.');
      return;
    }
    if (!isCurrent()) return;
    try {
      setSelection({ ...context, status: 'ready', bundle: parseSchoolAssessment(text) });
    } catch (error) {
      fail(error instanceof Error ? error.message : '문항 파일의 구성을 확인해 주세요.');
    }
  }

  function openReview() {
    if (disabled || !signedIn || !confirmed || !bundle || current?.epoch !== accountEpoch.current)
      return;
    try {
      onOpen(createSchoolAssessmentExam(bundle));
    } catch {
      setSelection({
        session: passageSession,
        epoch: accountEpoch.current,
        status: 'error',
        message: '문항 검토를 열지 못했습니다. 문항 파일을 다시 선택해 주세요.',
      });
    }
  }

  return (
    <section className="school-panel" aria-labelledby={`${id}-title`}>
      <h2 id={`${id}-title`}>문항 초안 가져오기</h2>
      <p>지문과 문항을 담은 초안을 불러와 정답과 채점 기준을 검토하세요.</p>
      <label className="school-upload min-w-0">
        <span>문항 파일 선택</span>
        <input
          type="file"
          accept=".json,application/json"
          aria-describedby={`${id}-file-help`}
          disabled={disabled || !signedIn}
          onChange={(event) => {
            const file = event.currentTarget.files?.[0];
            event.currentTarget.value = '';
            if (file) void readFile(file);
          }}
        />
      </label>
      <p id={`${id}-file-help`} className="school-detail">
        JSON 파일 · 최대 256 KiB · 지문당 {maxSchoolAssessmentQuestionsPerPassage}문항 · 시험지당{' '}
        {maxSchoolAssessmentQuestions}문항
      </p>
      {current?.status === 'reading' && <p role="status">문항 파일을 읽는 중입니다.</p>}
      {current?.status === 'error' && <p role="alert">{current.message}</p>}
      {bundle && (
        <>
          <div role="status" className="min-w-0 [overflow-wrap:anywhere]">
            <strong>{bundle.title}</strong>
            <p className="school-detail">
              지문 {bundle.passages.length}개 · 문항 {questionCount}개
            </p>
          </div>
          <div className="grid min-w-0 gap-2">
            {bundle.passages.map((passage, index) => (
              <details key={index} className="min-w-0 rounded-md border px-3">
                <summary className="min-h-11 cursor-pointer py-2.5 [overflow-wrap:anywhere]">
                  지문 {index + 1} · {passage.label} · {passage.questions.length}문항
                </summary>
                <p lang="en" className="pb-3 whitespace-pre-wrap [overflow-wrap:anywhere]">
                  {passage.text}
                </p>
              </details>
            ))}
          </div>
          <label className="school-check">
            <input
              type="checkbox"
              checked={confirmed}
              disabled={disabled || !signedIn}
              onChange={(event) => setConfirmed(event.currentTarget.checked)}
            />
            지문을 확인했고 수업에 사용할 권리가 있습니다.
          </label>
        </>
      )}
      <div className="school-actions">
        <Button
          type="button"
          variant="outline"
          disabled={disabled || !signedIn || !bundle || !confirmed}
          onClick={openReview}
        >
          가져온 문항 검토하기
        </Button>
      </div>
    </section>
  );
}
