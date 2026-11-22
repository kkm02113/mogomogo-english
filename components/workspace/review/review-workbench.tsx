'use client';
import { useEffect, useMemo, useState } from 'react';
import { Copy, LoaderCircle, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { validQuestion, type Exam, type Question } from '@/lib/exam';
import { regenerationIds } from '@/lib/review/regeneration';
import { verificationRecords } from '@/lib/review/verification';
import { modifiedQuestionIds } from '@/lib/review/warnings';
import type { ReviewPrefs } from '@/lib/review/state';
import { eligibleReviewIds, filterQuestions, nextQuestionId } from '@/lib/review/model';
import { schoolPhotoModel } from '@/lib/school/photo-questions';
import { QuestionReader } from './question-reader';
import { QuestionEditor } from './question-editor';
import { ReviewNavigation } from './review-navigation';
import { ReviewBulkActions } from './review-bulk-actions';
import { ReviewFilters } from './review-filters';
import { ReviewSummary } from './review-summary';
import { ReviewConfirmationDialog, type ReviewConfirmation } from './review-confirmation';
import { useReviewKeyboard } from './use-review-keyboard';
import { useMobileWorkspace } from '../use-mobile-workspace';

export type ReviewWorkbenchProps = {
  exam: Exam;
  prefs: ReviewPrefs;
  onPrefs: (patch: Partial<ReviewPrefs>) => void;
  onUpdate: (id: string, patch: Partial<Question>) => void;
  onAcknowledge: (id: string) => void;
  onBulkReview: (ids: string[]) => void;
  onDelete: (ids: string[]) => void;
  onRegenerate: (ids: string[]) => void;
  onCopy: (question: Question) => void;
  onOutput: () => void;
  busy: boolean;
  canOutput: boolean;
};

export function ReviewWorkbench({
  exam,
  prefs,
  onPrefs,
  onUpdate,
  onAcknowledge,
  onBulkReview,
  onDelete,
  onRegenerate,
  onCopy,
  onOutput,
  busy,
  canOutput,
}: ReviewWorkbenchProps) {
  const mobile = useMobileWorkspace();
  const canRegenerate = exam.generation?.model !== schoolPhotoModel;
  const [confirmation, setConfirmation] = useState<ReviewConfirmation | null>(null);
  const filtered = useMemo(() => filterQuestions(exam, prefs), [exam, prefs]);
  const modifiedIds = modifiedQuestionIds(exam, prefs.modifiedIds);
  const ids = filtered.map((q) => q.id);
  const current = exam.questions.find((q) => q.id === prefs.activeId) || filtered[0];
  const index = current ? exam.questions.indexOf(current) : -1;
  const selectedIds = prefs.selectedIds.filter((id) => exam.questions.some((q) => q.id === id));
  const candidates = eligibleReviewIds(
    exam,
    selectedIds.length ? selectedIds : ids,
    prefs.modifiedIds,
  );
  const warnings = (exam.qualityWarnings || []).filter((w) => w.questionId === current?.id);
  const pendingWarnings = warnings.some((w) => !w.acknowledgedAt);
  const nextId = current ? nextQuestionId(exam, ids, current.id, 1) : null;
  const previousId = current ? nextQuestionId(exam, ids, current.id, -1) : null;
  useEffect(() => {
    if (!current || prefs.activeId === current.id) return;
    let active = true;
    queueMicrotask(() => {
      if (active) onPrefs({ activeId: current.id });
    });
    return () => {
      active = false;
    };
  }, [current, prefs.activeId, onPrefs]);

  const focusReading = () => {
    requestAnimationFrame(() => {
      document.getElementById('review-reading-heading')?.focus({ preventScroll: !mobile });
    });
  };
  const select = (id: string) => {
    onPrefs({ activeId: id });
    focusReading();
  };
  const changeFilters = (patch: Partial<ReviewPrefs>, focusResult = false) => {
    const next = filterQuestions(exam, { ...prefs, ...patch });
    onPrefs({ ...patch, activeId: next[0]?.id || '' });
    if (mobile && focusResult && next.length) focusReading();
  };
  const edit = (open: boolean) => {
    if (!current) return;
    onPrefs({ editing: open });
    if (open)
      requestAnimationFrame(() => {
        const field = document.getElementById(`review-prompt-${current.id}`);
        field?.focus({ preventScroll: true });
        field?.scrollIntoView({ block: 'center' });
      });
  };
  const review = () => {
    if (current && !current.reviewed && validQuestion(current) && !busy)
      onUpdate(current.id, { reviewed: true });
  };
  function requestRegeneration(ids: string[]) {
    if (!canRegenerate) return;
    const targets = regenerationIds(exam, ids);
    if (targets.length > 1) setConfirmation({ kind: 'regenerate', ids: targets });
    else onRegenerate(targets);
  }
  function requestConfirmation(action: ReviewConfirmation) {
    if (action.kind === 'regenerate' && !canRegenerate) return;
    setConfirmation(
      action.kind === 'regenerate' ? { ...action, ids: regenerationIds(exam, action.ids) } : action,
    );
  }
  useReviewKeyboard({
    next: () => {
      if (nextId) select(nextId);
    },
    previous: () => {
      if (previousId) select(previousId);
    },
    edit: () => edit(true),
    review,
    regenerate: () => {
      if (current) requestRegeneration([current.id]);
    },
    busy,
  });
  const primary = !current
    ? '조건 초기화'
    : !current.reviewed
      ? '검토 완료'
      : pendingWarnings
        ? '경고를 확인해 주세요'
        : canOutput
          ? '시험지 출력하기'
          : nextId
            ? '다음 문항'
            : '검토할 문항 찾기';
  const reason =
    !current || busy
      ? ''
      : !current.reviewed && !validQuestion(current)
        ? '빈 항목, 중복 보기 또는 문항 형식을 확인해 주세요.'
        : current.reviewed && pendingWarnings
          ? '이 문항의 미확인 경고를 확인한 뒤 계속할 수 있어요.'
          : '';
  function advance() {
    if (!current) changeFilters({ status: 'all', type: 'all', passageId: 'all' }, true);
    else if (!current.reviewed) review();
    else if (pendingWarnings) return;
    else if (canOutput) onOutput();
    else if (nextId) select(nextId);
    else
      changeFilters(
        {
          status: (exam.qualityWarnings || []).some((w) => !w.acknowledgedAt)
            ? 'warnings'
            : 'unreviewed',
          type: 'all',
          passageId: 'all',
        },
        true,
      );
  }
  function confirm(action: ReviewConfirmation) {
    if (action.kind === 'review') onBulkReview(action.ids);
    else if (action.kind === 'delete') onDelete(action.ids);
    else onRegenerate(action.ids);
  }
  const filters = (
    <>
      <ReviewSummary exam={exam} modifiedIds={prefs.modifiedIds} />
      <ReviewFilters exam={exam} prefs={prefs} onChange={changeFilters} />
    </>
  );
  const bulk = (
    <ReviewBulkActions
      ids={ids}
      selectedIds={selectedIds}
      candidates={candidates}
      busy={busy}
      sample={exam.sample}
      canRegenerate={canRegenerate}
      onPrefs={onPrefs}
      onConfirm={requestConfirmation}
    />
  );
  const itemActions = current && (
    <div className="review-item-actions">
      <label>
        <input
          type="checkbox"
          checked={selectedIds.includes(current.id)}
          disabled={busy}
          onChange={(e) =>
            onPrefs({
              selectedIds: e.target.checked
                ? [...new Set([...selectedIds, current.id])]
                : selectedIds.filter((id) => id !== current.id),
            })
          }
        />
        현재 문항 선택
      </label>
      <Button variant="ghost" disabled={busy} onClick={() => onCopy(current)}>
        <Copy size={17} />
        문항 복사
      </Button>
      {canRegenerate && (
        <Button variant="ghost" disabled={busy} onClick={() => requestRegeneration([current.id])}>
          <RefreshCw size={17} />
          예시 문항 다시 만들기
        </Button>
      )}
      <Button variant="ghost" disabled>
        문제은행 준비 중
      </Button>
    </div>
  );
  return (
    <div className="review-workbench">
      {!mobile && filters}
      <ReviewNavigation
        exam={exam}
        current={current}
        ids={ids}
        selectedIds={selectedIds}
        previousId={previousId}
        nextId={nextId}
        onSelect={select}
      />
      {!mobile && bulk}
      {!mobile && itemActions}
      {current ? (
        <>
          {!ids.includes(current.id) && (
            <p className="review-help" role="status">
              현재 문항의 검토 상태가 바뀌었습니다. 경고 확인 후 다음 문항으로 이동하세요.
            </p>
          )}
          <div className="review-layout">
            <QuestionReader key={`read-${current.id}`} question={current} index={index} />
            <QuestionEditor
              key={`edit-${current.id}`}
              question={current}
              records={verificationRecords(current, exam)}
              editing={prefs.editing}
              onEdit={() => edit(!prefs.editing)}
              update={(patch) => {
                if (!busy) onUpdate(current.id, patch);
              }}
              acknowledge={onAcknowledge}
              warnings={warnings}
              busy={busy}
              modified={modifiedIds.includes(current.id)}
            />
          </div>
        </>
      ) : (
        <div className="review-empty" role="status">
          조건에 맞는 문항이 없습니다. 필터를 바꾸거나 조건을 초기화해 주세요.
        </div>
      )}
      {mobile && itemActions}
      {mobile && filters}
      {mobile && bulk}
      <p className="review-shortcuts">
        J/K 이전·다음 · E 편집 · Space 검토 완료{canRegenerate ? ' · R 예시로 다시 만들기' : ''}.{' '}
        입력 중에는 단축키가 작동하지 않습니다.
        {canRegenerate && ' 장문은 묶음 단위로 다시 만듭니다.'}
      </p>
      <div className="review-bottom">
        <div className="workspace-action-dock">
          {!!reason && (
            <p className="workspace-action-hint" id="review-action-reason" role="status">
              {reason}
            </p>
          )}
          <Button
            data-primary
            disabled={busy || !!reason}
            aria-describedby={reason ? 'review-action-reason' : undefined}
            onClick={advance}
          >
            {busy ? (
              <>
                <LoaderCircle className="spin" size={18} />
                예시 문항 생성 중…
              </>
            ) : (
              primary
            )}
          </Button>
        </div>
      </div>
      <ReviewConfirmationDialog
        action={confirmation}
        exam={exam}
        close={() => setConfirmation(null)}
        confirm={confirm}
      />
    </div>
  );
}
