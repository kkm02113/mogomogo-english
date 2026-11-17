'use client';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { SidebarProvider, SidebarInset, SidebarTrigger } from '@/components/ui/sidebar';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';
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
import { Toaster } from '@/components/ui/sonner';
import { toast } from 'sonner';
import { canExport } from '@/lib/exam';
import { PrintPreviewDialog } from '@/components/print-preview-dialog';
import { Navigation } from './navigation';
import { useAccount } from './account-provider';
import { useWorkspace } from './workspace-provider';
export function WorkspaceShell({ children }: { children: React.ReactNode }) {
  const {
    view,
    setView,
    saved,
    settings,
    setSettings,
    exam,
    preview,
    setPreview,
    deleting,
    setDeleting,
    remove,
    hydrated,
  } = useWorkspace();
  const { ready, connected, signedIn, email, signOut, accountEpoch } = useAccount();
  const { id } = useParams<{ id?: string }>();
  return (
    <SidebarProvider style={{ '--sidebar-width': '236px' } as React.CSSProperties}>
      <Navigation
        view={view}
        count={saved.length}
        onNavigate={setView}
        onSettings={() => setSettings(true)}
      />
      <SidebarInset>
        <header className="topbar">
          <div>
            <SidebarTrigger className="mobile-menu" />
            <span>작업 공간</span>
            <span className="crumb">/</span>
            <strong>
              {view === 'saved'
                ? '내 시험지'
                : view === 'references'
                  ? '교사 자료함'
                  : view === 'guide'
                    ? '이용 안내'
                    : view === 'review'
                      ? '문항 검토'
                      : '문제 만들기'}
            </strong>
          </div>
          <div className="topbar-account">
            <button
              className={'connection ' + (ready ? 'on' : '')}
              onClick={() => setSettings(true)}
            >
              <span />
              {ready ? 'AI 사용 가능' : '예시 체험 모드'}
            </button>
            {signedIn ? (
              <button className="account-button" onClick={signOut} title={email}>
                로그아웃
              </button>
            ) : (
              <Link className="account-button" href="/login">
                로그인
              </Link>
            )}
          </div>
        </header>
        <main className="workspace">
          {!hydrated ? (
            <p role="status">작업 공간을 불러오고 있습니다.</p>
          ) : !connected ? (
            <p role="alert">로그인 상태를 확인하지 못했습니다. 새로고침해 주세요.</p>
          ) : (
            children
          )}
        </main>
        <footer className="main-footer">
          모고모고 <span>선생님과 함께 다듬어 가는 영어 출제 도구</span>
        </footer>
      </SidebarInset>
      <Dialog open={settings} onOpenChange={setSettings}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>사용 설정</DialogTitle>
            <DialogDescription>AI 문제 생성은 운영자가 연결한 키로 제공됩니다.</DialogDescription>
          </DialogHeader>
          <div className="settings-status">
            <span className={'status-dot ' + (ready ? 'on' : '')} />
            {ready ? 'AI가 연결되어 있습니다.' : 'AI 연결을 준비하고 있습니다.'}
          </div>
          <p className="muted-copy">
            AI 키는 운영자가 서버에 연결합니다. 예시 편집과 PDF는 로그인 없이 사용할 수 있습니다.
          </p>
          <Button
            onClick={() => {
              setSettings(false);
              toast.success('설정을 적용했습니다.');
            }}
          >
            확인
          </Button>
        </DialogContent>
      </Dialog>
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
            <AlertDialogAction onClick={remove}>삭제</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      <Toaster richColors position="top-center" />
    </SidebarProvider>
  );
}
