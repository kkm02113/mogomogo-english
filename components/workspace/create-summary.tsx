'use client';
import { BookOpen, ArrowRight, FileText, Check, LoaderCircle, ShieldCheck } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { typeLabel } from '@/lib/exam';
import { useWorkspace } from './workspace-provider';
import { useAccount } from './account-provider';

export function CreateSummary() {
  const { types, difficulty, count, loadSample, generate, busy } = useWorkspace();
  const { ready } = useAccount();
  return (
    <aside className="summary-column">
      <section className="summary-card">
        <span className="summary-icon">
          <FileText size={25} />
        </span>
        <h2>이번 시험지</h2>
        <p>생성할 내용을 확인하세요.</p>
        <dl>
          <div>
            <dt>대상</dt>
            <dd>고등학교 2학년</dd>
          </div>
          <div>
            <dt>난이도</dt>
            <dd>{difficulty}</dd>
          </div>
          <div>
            <dt>문항 수</dt>
            <dd>{count}문항</dd>
          </div>
        </dl>
        <div className="summary-types">
          {types.map((t) => (
            <span key={t}>{typeLabel(t)}</span>
          ))}
          {!types.length && <span>유형을 선택해 주세요</span>}
        </div>
        <div className="output-note">
          <Check size={16} /> A4 시험지 PDF
          <br />
          <Check size={16} /> 정답·해설 별도 다운로드
        </div>
        <Button
          data-primary
          className="generate-button"
          onClick={generate}
          disabled={busy || !ready}
        >
          {busy ? <LoaderCircle className="spin" size={19} /> : <FileText size={19} />}{' '}
          {busy ? '문항을 만들고 있어요…' : 'AI 문제 만들기'}
          {!busy && <ArrowRight size={18} />}
        </Button>
        <p className="summary-hint">
          {ready
            ? '생성 후 선생님의 검토가 필요해요.'
            : '지금은 예시 시험지를 편집하고 출력할 수 있습니다.'}
        </p>
      </section>
      <button className="sample-card" onClick={loadSample}>
        <span className="sample-icon">
          <BookOpen size={22} />
        </span>
        <strong>먼저 둘러볼까요?</strong>
        <p>
          준비된 6문항으로
          <br />
          편집부터 PDF까지 체험해요.
        </p>
        <span className="sample-link">
          예시 시험지 둘러보기 <ArrowRight size={16} />
        </span>
      </button>
      <div className="trust-note">
        <ShieldCheck size={18} />
        <p>
          AI 초안을 선생님이 확인하고
          <br />
          완성하는 출제 도구입니다.
        </p>
      </div>
    </aside>
  );
}
