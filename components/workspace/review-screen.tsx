'use client';
import { useState } from 'react';
import { ArrowLeft, BookOpen, Eye, FolderOpen, LoaderCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { canExport } from '@/lib/exam';
import { createReviewPrefs } from '@/lib/review/state';
import { isSchoolModel, schoolAssessmentModel } from '@/lib/school/assessment-kind';
import { useWorkspace } from './workspace-provider';
import { ReviewWorkbench } from './review/review-workbench';
import { useReviewActions } from './review/use-review-actions';

export function ReviewScreen() {
  const {
    exam,
    setExam,
    setView,
    save,
    saving,
    referenceNames,
    setPreview,
    generationNotice,
    mockDraft,
    ui,
    setReviewPrefs,
    storageStatus,
    updateQuestion,
  } = useWorkspace();
  const actions = useReviewActions();
  const [defaults] = useState(createReviewPrefs);
  if (!exam) return null;
  const prefs = ui.review[exam.id] || defaults;
  const receipt = mockDraft.result?.examId === exam.id ? mockDraft.result : undefined;
  const schoolPhoto = isSchoolModel(exam.generation?.model);
  const notice =
    generationNotice ||
    (schoolPhoto
      ? exam.generation?.model === schoolAssessmentModel
        ? '가져온 출제안입니다. 정답의 유일성, 지문 근거와 채점 기준을 검토해 주세요.'
        : '기초 복습 예시입니다. 원문과 대조하는 빈칸과 단어 배열을 연습합니다.'
      : receipt?.failed
        ? `${receipt.expected}문항 중 ${receipt.generated}문항만 생성했습니다. 실패 ${receipt.failed}문항은 구성표를 확인하고 다시 생성해 주세요.`
        : exam.generation?.model.startsWith('mock/')
          ? '합성 예시 문항입니다. 입력 지문의 실제 출제 결과가 아닙니다.'
          : '');
  const savedAt = storageStatus.savedAt
    ? new Intl.DateTimeFormat('ko-KR', {
        hour: '2-digit',
        minute: '2-digit',
        hourCycle: 'h23',
      }).format(storageStatus.savedAt)
    : '';
  const storageLabel =
    storageStatus.kind === 'saved'
      ? `이 브라우저에 저장됨 ${savedAt}`
      : storageStatus.kind === 'unavailable'
        ? '브라우저 초안 저장 불가 · 내 시험지에 저장해 주세요'
        : '이 브라우저에 저장 중…';
  return (
    <>
      <button className="back-link" onClick={() => setView(schoolPhoto ? 'school' : 'create')}>
        <ArrowLeft size={17} />
        {schoolPhoto ? '내신 대비로' : '문제 만들기로'}
      </button>
      <h1 className="sr-only">문항 검토</h1>
      <div className="review-heading review-workspace-heading">
        <div>
          <Input
            className="title-input"
            aria-label="시험지 제목"
            value={exam.title}
            maxLength={100}
            disabled={actions.busy}
            onChange={(e) => setExam({ ...exam, title: e.target.value })}
          />
          <p data-status>{storageLabel}</p>
        </div>
        <div className="review-header-actions">
          <Button variant="outline" disabled={saving || actions.busy} onClick={save}>
            {saving ? <LoaderCircle className="spin" size={18} /> : <FolderOpen size={18} />}내
            시험지에 저장
          </Button>
          <Button
            variant="outline"
            disabled={!canExport(exam) || actions.busy}
            onClick={() => setPreview(true)}
          >
            <Eye size={18} />
            PDF 미리보기
          </Button>
        </div>
      </div>
      {!!notice && (
        <div className="review-generation-notice" role="status">
          <BookOpen size={19} />
          <p>{notice}</p>
        </div>
      )}
      {exam.sample && (
        <details className="review-sample-info">
          <summary>미리 작성된 예시 시험지입니다.</summary>
          <p>입력 지문으로 생성한 결과가 아닙니다. 수정·저장·출력 흐름을 체험할 수 있습니다.</p>
        </details>
      )}
      {exam.generation && (
        <details className="review-sample-info">
          <summary>생성 모델·참고 자료·공식 출처</summary>
          <div className="generation-meta">
            <strong>초안 · {exam.generation.model}</strong>
            <span>
              참고 자료:{' '}
              {exam.generation.references.length
                ? exam.generation.references
                    .map(
                      (ref) =>
                        `${referenceNames[ref.documentId] || '삭제된 자료'}${ref.page ? ` · ${ref.page}쪽` : ''}`,
                    )
                    .join(', ')
                : '없음'}
            </span>
            {exam.generation.webSources?.map((source) => (
              <a key={source.url} href={source.url} target="_blank" rel="noopener noreferrer">
                {source.title}
              </a>
            ))}
          </div>
        </details>
      )}
      <ReviewWorkbench
        exam={exam}
        prefs={prefs}
        onPrefs={(patch) => setReviewPrefs(exam.id, patch)}
        onUpdate={updateQuestion}
        onAcknowledge={actions.acknowledge}
        onBulkReview={actions.reviewMany}
        onDelete={actions.removeQuestions}
        onRegenerate={(ids) => {
          void actions.regenerate(ids);
        }}
        onCopy={(q) => {
          void actions.copy(q);
        }}
        onOutput={() => setPreview(true)}
        busy={actions.busy}
        canOutput={canExport(exam)}
      />
    </>
  );
}
