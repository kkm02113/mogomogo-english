'use client';

import { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Layers } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { PdfPages } from '@/components/pdf-pages';
import { useAccount } from '@/components/workspace/account-provider';
import {
  savedProfileSchema,
  type LayoutAnalysis,
  type SaveLayout,
} from '@/lib/format-import/layout-workspace';
import { neutralPrintTextSchema, type LayoutProfile } from '@/lib/render/profile';
import { requestExamPdf } from '@/lib/render/client';
import { createSampleExam } from '@/lib/sample';
import { LayoutFields } from './layout-fields';

export function LayoutEditor({
  analysis,
  draftId,
  busy,
  save,
}: {
  analysis: LayoutAnalysis;
  draftId: string;
  busy: boolean;
  save: (value: SaveLayout) => void;
}) {
  const { accountEpoch, passageSession } = useAccount();
  const [profile, setProfile] = useState(analysis.profile);
  const [name, setName] = useState('');
  const [confirmed, setConfirmed] = useState(false);
  const [overlay, setOverlay] = useState(false);
  const [sample] = useState(() => {
    const exam = createSampleExam();
    return {
      ...exam,
      title: '양식 비교용 예시 시험지',
      questions: exam.questions.map((question) => ({ ...question, reviewed: true })),
    };
  });
  const [result, setResult] = useState<{
    profile: LayoutProfile;
    bytes?: Uint8Array;
    error?: string;
    epoch: number;
  }>();
  const [painted, setPainted] = useState<Uint8Array>();
  const [paintError, setPaintError] = useState<Uint8Array>();
  const [attempt, setAttempt] = useState(0);
  const parsed = useMemo(() => savedProfileSchema.safeParse(profile), [profile]);
  useEffect(() => {
    if (!parsed.success) return;
    const controller = new AbortController();
    const epoch = accountEpoch.current;
    const current = () => !controller.signal.aborted && epoch === accountEpoch.current;
    const timer = window.setTimeout(() => {
      void requestExamPdf(sample, 'student', parsed.data, controller.signal)
        .then((bytes) => {
          if (current()) setResult({ profile, bytes, epoch });
        })
        .catch(() => {
          if (current()) setResult({ profile, epoch, error: '비교 PDF를 만들지 못했습니다.' });
        });
    }, 250);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [accountEpoch, attempt, parsed, passageSession, profile, sample]);

  const current =
    result?.profile === profile && result?.epoch === accountEpoch.current ? result : undefined;
  const bytes = current?.bytes;
  const previewError =
    current?.error || (bytes && paintError === bytes ? '비교 PDF를 표시하지 못했습니다.' : '');
  const previewReady = !!bytes && painted === bytes && !previewError;
  const nameValid = !!name.trim() && neutralPrintTextSchema.safeParse(name).success;

  return (
    <section className="layout-panel layout-editor" aria-labelledby="layout-compare-title">
      <div className="layout-compare-heading">
        <div>
          <h2 id="layout-compare-title">원본과 출력 비교</h2>
          <p>첫 쪽의 여백과 단을 비교하고, 필요한 값을 조정하세요.</p>
        </div>
        <Button
          type="button"
          variant="outline"
          aria-pressed={overlay}
          onClick={() => setOverlay(!overlay)}
        >
          <Layers aria-hidden="true" size={18} /> 겹쳐 보기
        </Button>
      </div>
      {analysis.notices.includes('OFFICIAL_HEADER_REPLACED') && (
        <p className="layout-note" role="status">
          원본에 있던 기관 명칭은 시험지 제목과 학원명 자리표시자로 바꿨습니다.
        </p>
      )}
      {analysis.notices.includes('PHOTO_PAPER_ASSUMED') && (
        <p className="layout-note" role="status">
          사진의 용지를 A4로 가정했습니다. 용지 크기와 여백을 확인해 주세요.
        </p>
      )}
      {analysis.reviewFields.length > 0 && (
        <p className="layout-note">
          <AlertTriangle aria-hidden="true" size={18} /> 확인이 필요한 항목{' '}
          {analysis.reviewFields.length}개가 있습니다.
        </p>
      )}
      <div
        className={overlay ? 'layout-sheets layout-sheets-overlay' : 'layout-sheets'}
        aria-label="첫 쪽 비교"
      >
        <figure className="layout-original">
          <figcaption>원본 첫 쪽</figcaption>
          <div className="layout-paper">
            {/* eslint-disable-next-line @next/next/no-img-element -- private, in-memory JPEG */}
            <img src={analysis.originalPreview} alt="원본 시험지 첫 쪽" />
          </div>
        </figure>
        <figure className="layout-reproduction">
          <figcaption>예시 출력 첫 쪽</figcaption>
          <div className="layout-paper">
            {bytes && !previewError && (
              <PdfPages
                bytes={bytes}
                firstPageOnly
                zoom={1}
                onReady={() => setPainted(bytes)}
                onError={() => setPaintError(bytes)}
              />
            )}
            {!previewReady && (
              <div
                className="layout-preview-status"
                role={previewError || !parsed.success ? 'alert' : 'status'}
              >
                {!parsed.success
                  ? '여백과 글자 크기 등 입력값을 확인해 주세요.'
                  : previewError || '비교 PDF를 준비하고 있습니다.'}
                {previewError && (
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => {
                      setResult(undefined);
                      setAttempt((value) => value + 1);
                    }}
                  >
                    다시 시도
                  </Button>
                )}
              </div>
            )}
          </div>
        </figure>
      </div>
      <fieldset className="layout-editor-fields" disabled={busy}>
        <legend>양식 값 조정</legend>
        <LayoutFields
          profile={profile}
          rules={analysis}
          onChange={(value) => {
            setProfile(value);
            setConfirmed(false);
          }}
        />
      </fieldset>
      <form
        className="layout-save"
        onSubmit={(event) => {
          event.preventDefault();
          if (!busy && previewReady && confirmed && nameValid && parsed.success)
            save({ id: draftId, name, confirmed: true, profile: parsed.data });
        }}
      >
        <label className="layout-field">
          <span>양식 이름</span>
          <input
            value={name}
            onChange={(event) => setName(event.target.value)}
            maxLength={60}
            placeholder="예: 고2 주간 모의고사"
            disabled={busy}
            required
          />
        </label>
        {!!name.trim() && !nameValid && (
          <small role="alert">공식 기관 명칭을 제외한 양식 이름을 입력해 주세요.</small>
        )}
        <label className="layout-toggle">
          <input
            type="checkbox"
            checked={confirmed}
            onChange={(event) => setConfirmed(event.target.checked)}
            disabled={busy || !previewReady}
          />
          <span>비교 화면과 확인이 필요한 값을 확인했어요.</span>
        </label>
        <Button
          type="submit"
          data-primary
          disabled={!previewReady || !confirmed || !nameValid || busy}
        >
          {busy ? '저장 중…' : '이 양식 저장'}
        </Button>
      </form>
    </section>
  );
}
