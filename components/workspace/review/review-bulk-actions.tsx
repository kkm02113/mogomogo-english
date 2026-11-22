'use client';
import { RefreshCw, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import type { ReviewPrefs } from '@/lib/review/state';
import type { ReviewConfirmation } from './review-confirmation';

export function ReviewBulkActions({
  ids,
  selectedIds,
  candidates,
  busy,
  sample,
  canRegenerate = true,
  onPrefs,
  onConfirm,
}: {
  ids: string[];
  selectedIds: string[];
  candidates: string[];
  busy: boolean;
  sample?: boolean;
  canRegenerate?: boolean;
  onPrefs: (patch: Partial<ReviewPrefs>) => void;
  onConfirm: (value: ReviewConfirmation) => void;
}) {
  return (
    <details className="review-bulk">
      <summary>일괄 작업 · 선택 {selectedIds.length}문항</summary>
      <div className="review-bulk-actions">
        <Button
          variant="outline"
          disabled={!ids.length || busy}
          onClick={() =>
            onPrefs({
              selectedIds: ids.every((id) => selectedIds.includes(id))
                ? selectedIds.filter((id) => !ids.includes(id))
                : [...new Set([...selectedIds, ...ids])],
            })
          }
        >
          조건에 맞는 문항 선택·해제
        </Button>
        <Button
          variant="outline"
          disabled={!candidates.length || busy}
          onClick={() => onConfirm({ kind: 'review', ids: candidates })}
        >
          {sample ? '전체 검토 완료' : '안전한 문항 일괄 검토'}
        </Button>
        <Button
          variant="outline"
          disabled={!selectedIds.length || busy}
          onClick={() => onConfirm({ kind: 'delete', ids: selectedIds })}
        >
          <Trash2 size={18} />
          선택 삭제
        </Button>
        {canRegenerate && (
          <Button
            variant="outline"
            disabled={!selectedIds.length || busy}
            onClick={() => onConfirm({ kind: 'regenerate', ids: selectedIds })}
          >
            <RefreshCw size={18} />
            선택 다시 만들기
          </Button>
        )}
      </div>
      <p className="review-help">
        경고·검증 실패가 없는 올바른 문항만 일괄 검토합니다. 선택 작업은 필터 밖의 선택 문항도
        포함합니다.
      </p>
    </details>
  );
}
