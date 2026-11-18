'use client';
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogCancel,
  AlertDialogAction,
} from '@/components/ui/alert-dialog';
import type { Exam } from '@/lib/exam';

export type ReviewConfirmation = { kind: 'review' | 'delete' | 'regenerate'; ids: string[] };
export function ReviewConfirmationDialog({
  action,
  exam,
  close,
  confirm,
}: {
  action: ReviewConfirmation | null;
  exam: Exam;
  close: () => void;
  confirm: (action: ReviewConfirmation) => void;
}) {
  const title =
    action?.kind === 'review'
      ? '안전한 문항의 검토를 완료할까요?'
      : action?.kind === 'delete'
        ? '선택한 문항을 삭제할까요?'
        : '선택한 문항을 예시로 다시 만들까요?';
  const label =
    action?.kind === 'review'
      ? '검토 완료로 표시'
      : action?.kind === 'delete'
        ? '선택 문항 삭제'
        : '예시 문항으로 다시 만들기';
  return (
    <AlertDialog
      open={!!action}
      onOpenChange={(open) => {
        if (!open) close();
      }}
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>
            {action?.ids.length ?? 0}문항에 적용합니다. 필터 밖의 선택 문항도 포함할 수 있습니다.{' '}
            {action?.kind === 'review'
              ? '경고·검증 실패가 없고 형식이 올바른 문항만 표시합니다.'
              : action?.kind === 'delete'
                ? '남은 번호는 유지하며 번호·누락·정답 분포를 다시 확인해야 합니다.'
                : '비용 없는 Mock 합성 예시로 바꾸며 장문 묶음 전체를 처리합니다. 선택하지 않은 형제 문항의 수정 내용도 바뀝니다. 검토와 경고 확인을 다시 진행해야 합니다.'}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <p className="review-confirm-numbers">
          대상 번호:{' '}
          {exam.questions
            .filter((q) => action?.ids.includes(q.id))
            .map((q) => q.number ?? exam.questions.indexOf(q) + 1)
            .join(', ')}
        </p>
        <AlertDialogFooter>
          <AlertDialogCancel onClick={close}>취소</AlertDialogCancel>
          <AlertDialogAction
            data-primary
            onClick={() => {
              if (action) confirm(action);
              close();
            }}
          >
            {label}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
