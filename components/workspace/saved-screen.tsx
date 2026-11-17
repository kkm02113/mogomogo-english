'use client';
import Link from 'next/link';
import { Plus, FolderOpen, ArrowRight, FileText, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useWorkspace } from './workspace-provider';
import { useAccount } from './account-provider';
import { SavedError } from './saved-error';

export function SavedScreen() {
  const { loadSample, setView, openExam, saved, savedLoaded, savedError, setDeleting } =
    useWorkspace();
  const { signedIn, connected } = useAccount();
  return (
    <>
      <div className="page-heading saved-heading">
        <div>
          <p className="eyebrow">수업 준비 기록</p>
          <h1>
            내 시험지 <span>{saved.length}</span>
          </h1>
          <p>저장한 시험지를 다시 열고, 다음 수업에 활용해 보세요.</p>
        </div>
        <Button onClick={() => setView('create')}>
          <Plus size={18} /> 새 시험지
        </Button>
      </div>
      <div className="storage-note">
        시험지는 로그인한 선생님의 계정에 저장됩니다. 이전 체험판에서 만든 시험지는{' '}
        <a
          href="https://mogomogo-english.kkm02113.chatgpt.site/"
          target="_blank"
          rel="noopener noreferrer"
        >
          기존 사이트
        </a>
        에서 PDF로 내려받아 보관해 주세요.
      </div>
      {!signedIn && (
        <div className="info-banner">
          시험지를 저장하고 다른 기기에서 사용하려면 <Link href="/login">로그인</Link>해 주세요.
        </div>
      )}
      {!connected && (
        <div className="info-banner">
          저장 서버 연결을 확인하지 못했습니다. 페이지를 새로고침해 주세요.
        </div>
      )}
      {!savedLoaded ? (
        <p role="status">시험지 목록을 불러오고 있습니다.</p>
      ) : savedError ? (
        <SavedError />
      ) : saved.length ? (
        <div className="saved-grid">
          {saved.map((e) => (
            <article className="saved-card" key={e.id}>
              <div className="saved-card-top">
                <FileText size={26} />
                <span>{e.sample ? '예시 편집본' : 'AI 초안'}</span>
              </div>
              <h2>{e.title}</h2>
              <p>
                고2 영어 · {e.difficulty} · {e.questions.length}문항
              </p>
              <small>{new Date(e.createdAt).toLocaleDateString('ko-KR')}</small>
              <div className="saved-actions">
                <Button
                  variant="outline"
                  onClick={() => {
                    openExam(e);
                  }}
                >
                  열어보기 <ArrowRight size={17} />
                </Button>
                <Button
                  variant="ghost"
                  aria-label={e.title + ' 삭제'}
                  onClick={() => setDeleting(e)}
                >
                  <Trash2 size={18} />
                </Button>
              </div>
            </article>
          ))}
        </div>
      ) : (
        <div className="empty-state">
          <FolderOpen size={45} />
          <h2>첫 시험지를 기다리고 있어요</h2>
          <p>예시 시험지를 열어 수정하고 저장해 보세요.</p>
          <Button onClick={loadSample}>
            예시 시험지 열기 <ArrowRight size={17} />
          </Button>
        </div>
      )}
    </>
  );
}
