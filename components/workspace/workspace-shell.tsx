'use client';
import Link from 'next/link';
import { BookOpen, CircleCheck, Info } from 'lucide-react';
import { Toaster } from '@/components/ui/sonner';
import { Navigation } from './navigation';
import { useAccount } from './account-provider';
import { useWorkspace } from './workspace-provider';
import { WorkspaceDialogs } from './workspace-dialogs';
import { viewLabels } from './routes';

export function WorkspaceShell({ children }: { children: React.ReactNode }) {
  const { view, hydrated, goLogin } = useWorkspace();
  const { ready, connected, signedIn, email, signOut, preview } = useAccount();
  const StatusIcon = ready ? CircleCheck : Info;
  return (
    <div className="workspace-app">
      <Navigation view={view} />
      <div className="workspace-main">
        <header className="app-topbar">
          <div className="app-location">
            <Link className="mobile-brand" href="/" aria-label="모고모고 홈">
              <BookOpen size={24} aria-hidden="true" />
            </Link>
            <strong>{viewLabels[view]}</strong>
          </div>
          <div className="app-account">
            <Link className="connection" href="/settings" data-status>
              <StatusIcon size={18} aria-hidden="true" />
              <span>{preview ? 'Mock 테스트' : ready ? '문항 생성 가능' : '예시 편집·출력'}</span>
            </Link>
            {signedIn ? (
              <button className="account-button" onClick={signOut} title={email}>
                로그아웃
              </button>
            ) : (
              <Link
                className="account-button"
                href="/login"
                onNavigate={(event) => {
                  event.preventDefault();
                  goLogin(view === 'create' ? 'mock' : 'review');
                }}
              >
                로그인
              </Link>
            )}
            <button hidden type="button" aria-label="도우미">
              도우미
            </button>
          </div>
        </header>
        <main className="workspace" id="main-content">
          {!hydrated ? (
            <p role="status">작업 공간을 불러오고 있습니다.</p>
          ) : !connected ? (
            <p role="alert">로그인 상태를 확인하지 못했습니다. 새로고침해 주세요.</p>
          ) : (
            children
          )}
        </main>
        <footer className="app-footer">
          <span>모고모고</span>
          <Link href="/guide">이용 안내</Link>
        </footer>
      </div>
      <WorkspaceDialogs />
      <Toaster richColors position="top-center" />
    </div>
  );
}
