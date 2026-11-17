'use client';
import { useState } from 'react';
import Link from 'next/link';

type DraftResult = {
  title: string;
  passage: string;
  researchSummary: string;
  sources: { title: string; url: string }[];
};

export function PassageResearch({
  signedIn,
  ready,
  seedText,
  difficulty,
  types,
  getAccountEpoch,
  onPassage,
  onLogin,
}: {
  signedIn: boolean;
  ready: boolean;
  seedText: string;
  difficulty: string;
  types: string[];
  getAccountEpoch: () => number;
  onPassage: (result: DraftResult, epoch: number) => void;
  onLogin?: () => void;
}) {
  const [topic, setTopic] = useState('');
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('');
  const [result, setResult] = useState<DraftResult | null>(null);

  async function draft() {
    if (!signedIn) return;
    if (topic.trim().length < 3) {
      setStatus('새 지문의 주제를 3자 이상 입력해 주세요.');
      return;
    }
    const epoch = getAccountEpoch();
    setBusy(true);
    setStatus('고2 기출을 조사하고 새 지문을 쓰고 있어요…');
    setResult(null);
    try {
      const response = await fetch('/api/passages/draft', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ topic: topic.trim(), difficulty, types, seedText }),
      });
      const data = (await response.json()) as DraftResult & { error?: string };
      if (epoch !== getAccountEpoch()) return;
      if (!response.ok) throw new Error(data.error || '새 지문을 만들지 못했습니다.');
      if (!data.passage || !Array.isArray(data.sources) || !data.sources.length)
        throw new Error('출처와 지문을 확인할 수 없습니다.');
      setResult(data);
      onPassage(data, epoch);
      setStatus('새 지문을 입력란에 적용했습니다. 출처와 문장을 확인한 뒤 문제를 만들어 주세요.');
    } catch (error) {
      if (epoch === getAccountEpoch()) setStatus((error as Error).message);
    } finally {
      if (epoch === getAccountEpoch()) setBusy(false);
    }
  }

  return (
    <div className="passage-research">
      <h3>고2 기출을 참고해 새 지문 만들기</h3>
      <p>
        EBSi 공식 기출의 소재·글 흐름을 조사해 새로운 영어 지문을 작성합니다. 기존 기출 문장은
        복사하지 않습니다.
      </p>
      <label htmlFor="new-passage-topic">새 지문 주제</label>
      <input
        id="new-passage-topic"
        aria-label="새 지문 주제"
        value={topic}
        maxLength={120}
        onChange={(event) => setTopic(event.target.value)}
        placeholder="예: 도시의 녹지와 사람들의 선택"
      />
      {seedText.trim() && (
        <small>
          현재 입력한 지문도 소재와 구성 참고용으로 전달됩니다. 새 지문을 만들면 입력란의 내용이
          바뀝니다.
        </small>
      )}
      {signedIn ? (
        <button
          type="button"
          className="reference-primary"
          disabled={!ready || busy || topic.trim().length < 3}
          onClick={draft}
        >
          {busy ? '기출 조사·지문 생성 중…' : '기출 조사해 새 지문 만들기'}
        </button>
      ) : (
        <p>
          새 지문을 만들려면{' '}
          <Link
            href="/login"
            onNavigate={(event) => {
              if (!onLogin) return;
              event.preventDefault();
              onLogin();
            }}
          >
            로그인
          </Link>
          해 주세요.
        </p>
      )}
      {!ready && <small>AI 연결이 확인되면 사용할 수 있습니다.</small>}
      {status && (
        <p role="status" className="reference-status">
          {status}
        </p>
      )}
      {result && (
        <div className="passage-research-result">
          <strong>참고한 공식 자료</strong>
          <p>{result.researchSummary}</p>
          <ul>
            {result.sources.map((source) => (
              <li key={source.url}>
                <a href={source.url} target="_blank" rel="noopener noreferrer">
                  {source.title}
                </a>
              </li>
            ))}
          </ul>
          <small>아래 지문과 정답은 선생님이 최종 확인해 주세요.</small>
        </div>
      )}
    </div>
  );
}
