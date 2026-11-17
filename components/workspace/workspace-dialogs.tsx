'use client';
import { useParams } from 'next/navigation';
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
import { canExport } from '@/lib/exam';
import { PrintPreviewDialog } from '@/components/print-preview-dialog';
import { useAccount } from './account-provider';
import { useWorkspace } from './workspace-provider';
export function WorkspaceDialogs() {
  const { exam, preview, setPreview, deleting, setDeleting, remove, hydrated } = useWorkspace();
  const { accountEpoch } = useAccount();
  const { id } = useParams<{ id?: string }>();
  return (
    <>
      {hydrated && exam && exam.id === id && preview && canExport(exam) && (
        <PrintPreviewDialog
          exam={exam}
          onOpenChange={setPreview}
          getAccountEpoch={() => accountEpoch.current}
        />
      )}
      <AlertDialog
        open={!!deleting}
        onOpenChange={(open) => {
          if (!open) setDeleting(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>시험지를 삭제할까요?</AlertDialogTitle>
            <AlertDialogDescription>
              ‘{deleting?.title}’을 내 시험지에서 삭제합니다. 다운로드한 PDF는 유지됩니다.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>취소</AlertDialogCancel>
            <AlertDialogAction data-primary onClick={remove}>
              삭제
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
