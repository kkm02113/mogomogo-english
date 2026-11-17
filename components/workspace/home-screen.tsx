'use client';

import Link from 'next/link';
import { ArrowRight, FileText, School, PencilLine, Clock3 } from 'lucide-react';
import { validQuestion } from '@/lib/exam';
import { Button } from '@/components/ui/button';
import { useWorkspace } from './workspace-provider';
import { useAccount } from './account-provider';
import { SavedError } from './saved-error';

const modes = {
  mock: {
    title: '모의고사',
    label: '모의고사 만들기',
    href: '/mock/new',
    icon: FileText,
    description: '영어 지문으로 문항을 만들고, 검토한 뒤 출력합니다.',
  },
  school: {
    title: '내신 대비',
    label: '내신 대비 만들기',
    href: '/school',
    icon: School,
    description: '학교별 시험 범위 자료를 모아 내신을 준비합니다.',
  },
};

export function HomeScreen() {
  const { lastMode, exam, mockDraft, title, saved, savedLoaded, savedError, openExam, setView } =
    useWorkspace();
  const { signedIn } = useAccount();
  const preferred = modes[lastMode];
  const reviewed =
    exam?.questions.filter((question) => question.reviewed && validQuestion(question)).length || 0;
  const recent = [...saved].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 5);
  return (
    <div className="home-screen">
      <div className="page-heading">
        <p className="eyebrow">영어 시험지 작업 공간</p>
        <h1>어떤 시험지를 만들까요?</h1>
        <p>필요한 자료를 준비하고, 검토한 문항으로 시험지를 완성하세요.</p>
      </div>
      <div className="mode-starts">
        {[lastMode, lastMode === 'mock' ? 'school' : 'mock'].map((key) => {
          const mode = modes[key as keyof typeof modes];
          return (
            <Link className="mode-start" href={mode.href} aria-label={mode.label} key={key}>
              <mode.icon size={26} aria-hidden="true" />
              <div>
                <h2>{mode.title}</h2>
                <p>{mode.description}</p>
              </div>
              <span>
                {mode.label}
                <ArrowRight size={18} aria-hidden="true" />
              </span>
            </Link>
          );
        })}
      </div>
      <section className="home-section" aria-labelledby="resume-heading">
        <h2 id="resume-heading">
          <PencilLine size={19} aria-hidden="true" />
          이어서 하기
        </h2>
        {exam ? (
          <div className="resume-row">
            <div>
              <strong>{exam.title}</strong>
              <span data-status>
                검토 {reviewed}/{exam.questions.length}문항
              </span>
            </div>
            <Button variant="outline" onClick={() => openExam(exam)}>
              이어서 검토
              <ArrowRight size={17} />
            </Button>
          </div>
        ) : mockDraft.passages.some((passage) => passage.text.trim()) ? (
          <div className="resume-row">
            <div>
              <strong>{title || '작성 중인 모의고사'}</strong>
              <span>지문을 작성하고 있습니다.</span>
            </div>
            <Button variant="outline" onClick={() => setView('create')}>
              이어서 작성
              <ArrowRight size={17} />
            </Button>
          </div>
        ) : (
          <p className="home-empty">작성 중인 시험지가 여기에 표시됩니다.</p>
        )}
      </section>
      <section className="home-section" aria-labelledby="recent-heading">
        <div className="home-section-heading">
          <h2 id="recent-heading">
            <Clock3 size={19} aria-hidden="true" />
            최근 시험지
          </h2>
          <Link href="/exams">
            전체 보기
            <ArrowRight size={16} />
          </Link>
        </div>
        {savedError ? (
          <SavedError />
        ) : !savedLoaded ? (
          <p role="status">시험지 목록을 불러오고 있습니다.</p>
        ) : recent.length ? (
          <div className="recent-exams">
            {recent.map((item) => (
              <article className="recent-exam" key={item.id}>
                <div>
                  <strong>{item.title}</strong>
                  <span>
                    {item.questions.length}문항 ·{' '}
                    {new Date(item.createdAt).toLocaleDateString('ko-KR')}
                  </span>
                </div>
                <Button
                  variant="ghost"
                  onClick={() => openExam(item)}
                  aria-label={`${item.title} 검토`}
                >
                  검토
                  <ArrowRight size={17} />
                </Button>
              </article>
            ))}
          </div>
        ) : (
          <p className="home-empty">
            {signedIn
              ? '저장한 시험지가 아직 없습니다.'
              : '로그인하면 저장한 시험지를 이어서 사용할 수 있습니다.'}
          </p>
        )}
      </section>
      <div className="page-primary-row">
        <p>마지막으로 사용한 모드에서 바로 시작할 수 있습니다.</p>
        <Link className="primary-link" data-primary href={preferred.href}>
          {preferred.title} 시작
          <ArrowRight size={18} aria-hidden="true" />
        </Link>
      </div>
    </div>
  );
}
