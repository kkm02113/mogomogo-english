'use client';

import { useEffect } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { ArrowLeft, ArrowRight, Info, LoaderCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { wizardSteps } from '@/lib/mock-exam/catalog';
import { validatePassages, validateBlueprint } from '@/lib/mock-exam/request';
import { useWorkspace } from './workspace-provider';
import { useAccount } from './account-provider';
import { PassageSection } from './passage-section';
import { MockPassageList } from './mock/passage-list';
import { MockBlueprintScreen } from './mock/blueprint-screen';
import { MockConfirmScreen, mockConfirmationError } from './mock/confirm-screen';

export function CreateScreen() {
  const { mockDraft, setMockDraft, title, difficulty, loadSample, generate, busy } = useWorkspace();
  const { signedIn, redirecting } = useAccount();
  const router = useRouter();
  const params = useSearchParams();
  const requested = params.get('step');
  const passageErrors = validatePassages(mockDraft);
  const blueprintErrors = validateBlueprint(mockDraft);
  const maxStep = passageErrors.length ? 0 : blueprintErrors.length ? 1 : 2;
  const desired = wizardSteps.findIndex((step) => step === (requested || mockDraft.step));
  const index = Math.min(Math.max(desired, 0), maxStep);
  const step = wizardSteps[index];
  const confirmationError = index === 2 ? mockConfirmationError(mockDraft, title, difficulty) : '';
  const errors =
    index === 0
      ? passageErrors
      : index === 1
        ? blueprintErrors
        : confirmationError
          ? [confirmationError]
          : [];
  const go = (next: number) => router.push(`/mock/new?step=${wizardSteps[next]}`);

  useEffect(() => {
    if (redirecting) return;
    if ((requested && requested !== step) || (!requested && index > 0))
      router.replace(`/mock/new?step=${step}`);
  }, [requested, step, index, router, redirecting]);
  useEffect(() => {
    let active = true;
    queueMicrotask(() => {
      if (active) setMockDraft((draft) => (draft.step === step ? draft : { ...draft, step }));
    });
    document.getElementById('mock-step-heading')?.focus({ preventScroll: true });
    window.scrollTo({ top: 0 });
    return () => {
      active = false;
    };
  }, [step, setMockDraft]);

  return (
    <div className="mock-wizard">
      <div className="page-heading">
        <p className="eyebrow">고2 영어 수업 준비</p>
        <h1>모의고사 만들기</h1>
        <p>지문을 준비하고, 번호별 구성을 확인한 뒤 생성하세요.</p>
      </div>
      <nav className="mock-step-nav" aria-label="모의고사 작성 단계">
        <ol>
          {['지문', '구성표', '확인'].map((label, i) => (
            <li key={label}>
              <button
                type="button"
                aria-current={i === index ? 'step' : undefined}
                disabled={i > maxStep || busy}
                onClick={() => go(i)}
              >
                <span>{i + 1}</span>
                {label}
              </button>
            </li>
          ))}
        </ol>
      </nav>
      {index === 0 && (
        <>
          <MockPassageList />
          <PassageSection key={mockDraft.activePassageId} />
          <div className="mock-sample">
            <p>편집과 출력부터 확인하려면 준비된 시험지를 열어 보세요.</p>
            <Button variant="outline" onClick={loadSample}>
              예시 시험지 열기 <ArrowRight size={17} />
            </Button>
          </div>
        </>
      )}
      {index === 1 && <MockBlueprintScreen />}
      {index === 2 && <MockConfirmScreen />}
      {!!errors.length && (
        <div className="mock-feedback" id="mock-step-issues" role="status">
          <Info size={20} />
          <div>
            {errors.slice(0, 3).map((error) => (
              <p key={error}>{error}</p>
            ))}
            {errors.length > 3 && <p>외 {errors.length - 3}개 항목을 확인해 주세요.</p>}
          </div>
        </div>
      )}
      <div className="mock-step-actions">
        {index > 0 ? (
          <Button variant="outline" disabled={busy} onClick={() => go(index - 1)}>
            <ArrowLeft size={17} /> 이전 단계
          </Button>
        ) : (
          <span />
        )}
        {index < 2 ? (
          <Button
            data-primary
            disabled={!!errors.length || busy}
            aria-describedby={errors.length ? 'mock-step-issues' : undefined}
            onClick={() => go(index + 1)}
          >
            {index === 0 ? '구성표로' : '확인으로'} <ArrowRight size={18} />
          </Button>
        ) : (
          <Button
            data-primary
            disabled={!!errors.length || busy}
            aria-busy={busy}
            aria-describedby={errors.length ? 'mock-step-issues' : undefined}
            onClick={generate}
          >
            {busy ? (
              <>
                <LoaderCircle className="spin" size={18} aria-hidden="true" /> 예시 문항 생성 중
              </>
            ) : signedIn ? (
              '예시 문항 생성'
            ) : (
              '로그인하고 생성'
            )}
          </Button>
        )}
      </div>
      <div className="sr-only" role="status">
        {busy ? '합성 예시 문항을 생성하고 검증하고 있습니다.' : ''}
      </div>
    </div>
  );
}
