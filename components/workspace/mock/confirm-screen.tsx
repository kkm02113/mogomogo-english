'use client';
import { Info } from 'lucide-react';
import { buildMockRequest, collectMockSources } from '@/lib/mock-exam/request';
import { mockSlots } from '@/lib/mock-exam/catalog';
import { useWorkspace } from '../workspace-provider';

export function MockConfirmScreen() {
  const { mockDraft, setMockDraft, title, difficulty, setDifficulty, busy } = useWorkspace();
  const rows = mockDraft.rows.filter((row) => row.enabled);
  const used = new Set(rows.map((row) => row.passageId));
  const sources = collectMockSources(mockDraft);
  return (
    <section className="mock-confirm">
      <h2 id="mock-step-heading" tabIndex={-1}>
        확인과 생성
      </h2>
      <div className="mock-feedback" data-status>
        <Info size={22} />
        <p>
          현재는 비용 없는 모의 생성으로 흐름을 확인합니다. 입력 지문의 실제 출제 결과가 아닌 합성
          예시 문항을 만듭니다.
        </p>
      </div>
      <dl className="mock-summary">
        <div>
          <dt>시험지</dt>
          <dd>{title.trim() || '고2 영어 모의 연습'}</dd>
        </div>
        <div>
          <dt>선택 문항</dt>
          <dd>
            {rows.length}문항 · {rows.reduce((sum, row) => sum + row.points, 0)}점
          </dd>
        </div>
        <div>
          <dt>연결 지문</dt>
          <dd>
            {used.size}개 / 준비 {mockDraft.passages.length}개
          </dd>
        </div>
        <div>
          <dt>현재 생성 비용</dt>
          <dd>0원 (합성 예시)</dd>
        </div>
        <div>
          <dt>실제 생성 비용·시간</dt>
          <dd>미측정 — 모델 평가 후 제공합니다.</dd>
        </div>
      </dl>
      <div className="mock-settings">
        <label>
          난이도 목표
          <select
            aria-label="난이도 목표"
            value={difficulty}
            disabled={busy}
            onChange={(event) => setDifficulty(event.target.value)}
          >
            <option>기본</option>
            <option>보통</option>
            <option>심화</option>
          </select>
        </label>
        <label>
          출력 용지
          <select
            aria-label="출력 용지"
            value={mockDraft.paper}
            disabled={busy}
            onChange={(event) =>
              setMockDraft((draft) => ({ ...draft, paper: event.target.value as 'A4' | 'B4' }))
            }
          >
            <option>A4</option>
            <option>B4</option>
          </select>
        </label>
        <label>
          문항 번호
          <select
            aria-label="문항 번호 방식"
            value={mockDraft.numbering}
            disabled={busy}
            onChange={(event) =>
              setMockDraft((draft) => ({
                ...draft,
                numbering: event.target.value as 'original' | 'sequential',
              }))
            }
          >
            <option value="original">18~45번 중 원래 번호 유지</option>
            <option value="sequential">1번부터 연속 번호</option>
          </select>
        </label>
      </div>
      <p className="mock-help">
        기본 모의고사 양식 · 2단. 양식 가져오기와 실제 모델 평가는 후속 단계입니다. 생성 후 모든
        문항과 경고를 확인해야 출력할 수 있습니다.
      </p>
      <div className="mock-confirm-list" aria-label="최종 문항 구성">
        {rows.map((row, index) => (
          <div key={row.number}>
            <strong>
              {mockDraft.numbering === 'original' ? row.number : index + 1}번 ·{' '}
              {mockSlots.find((slot) => slot.number === row.number)!.label}
            </strong>
            <span>
              {mockDraft.passages.find((passage) => passage.id === row.passageId)?.label || '지문'}{' '}
              · {row.points}점
            </span>
          </div>
        ))}
      </div>
      {!!sources.length && (
        <div className="mock-source-list">
          <h3>지문 준비 출처</h3>
          {sources.map((source) => (
            <a key={source.url} href={source.url} target="_blank" rel="noopener noreferrer">
              {source.title}
            </a>
          ))}
        </div>
      )}
    </section>
  );
}
export function mockConfirmationError(
  draft: Parameters<typeof buildMockRequest>[0],
  title: string,
  difficulty: string,
) {
  try {
    buildMockRequest(
      draft,
      title,
      difficulty as '기본' | '보통' | '심화',
      '00000000-0000-4000-8000-000000000000',
    );
    return '';
  } catch (error) {
    return error instanceof Error ? error.message : '구성표를 확인해 주세요.';
  }
}
