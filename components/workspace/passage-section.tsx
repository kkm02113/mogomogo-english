'use client';
import { ArrowRight } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { samplePassage } from '@/lib/sample';
import { PassageUpload } from '@/components/passage-upload';
import { PassageResearch } from '@/components/passage-research';
import { useWorkspace } from './workspace-provider';
import { useAccount } from './account-provider';

export function PassageSection() {
  const {
    passage,
    setPassage,
    passageFile,
    setPassageFile,
    setWebSources,
    title,
    setTitle,
    types,
    difficulty,
    words,
    setView,
  } = useWorkspace();
  const { signedIn, ready, accountEpoch, passageSession } = useAccount();
  return (
    <section className="panel">
      <div className="section-title">
        <span className="section-number">01</span>
        <div>
          <h2>지문을 준비해 주세요</h2>
          <p>파일·사진·텍스트 또는 기출을 참고한 새 지문을 사용할 수 있어요.</p>
        </div>
      </div>
      <label className="field-label" htmlFor="exam-title">
        시험지 이름 <span>선택</span>
      </label>
      <Input
        id="exam-title"
        value={title}
        maxLength={100}
        onChange={(e) => setTitle(e.target.value)}
        placeholder="예: 2학년 3반 · 10월 독해 연습"
      />
      <PassageUpload
        key={`${signedIn ? 'signed-in' : 'guest'}-upload-${passageSession}`}
        signedIn={signedIn}
        getAccountEpoch={() => accountEpoch.current}
        onClear={() => {
          setPassage('');
          setPassageFile('');
          setWebSources([]);
        }}
        onOpenLibrary={() => setView('references')}
        onPassage={(text, filename, epoch) => {
          if (epoch !== accountEpoch.current) return;
          setPassage(text);
          setPassageFile(filename);
          setWebSources([]);
          if (!title) setTitle(filename.replace(/\.[^.]+$/, ''));
        }}
      />
      <div className="passage-label">
        <label className="field-label" htmlFor="passage">
          {passageFile ? `${passageFile} · 지문 검토` : '지문 텍스트 직접 입력·붙여넣기'}
        </label>
        <button
          type="button"
          onClick={() => {
            setPassage(samplePassage);
            setPassageFile('예시 지문');
            setWebSources([]);
            if (!title) setTitle('작은 행동이 만드는 변화');
          }}
        >
          예시 지문으로 체험 <ArrowRight size={14} />
        </button>
      </div>
      <>
        <Textarea
          id="passage"
          className="passage-input"
          value={passage}
          maxLength={12000}
          onChange={(e) => {
            setPassage(e.target.value);
            setWebSources([]);
            if (!passageFile) setPassageFile('직접 입력한 지문');
          }}
          placeholder="영어 지문을 붙여넣거나 직접 입력하세요. 50단어 이상 필요합니다."
          aria-label="지문 텍스트 직접 입력 또는 추출 결과 수정"
        />
        <div className="input-meta">
          <span>원본을 사용했다면 대조하고 정답표·개인정보를 제거해 주세요.</span>
          <span>
            {words} 단어 · {passage.length.toLocaleString()} / 12,000자
          </span>
        </div>
      </>
      <PassageResearch
        key={`${signedIn ? 'signed-in' : 'guest'}-research-${passageSession}`}
        signedIn={signedIn}
        getAccountEpoch={() => accountEpoch.current}
        ready={ready}
        seedText={passage}
        difficulty={difficulty}
        types={types}
        onPassage={(result, epoch) => {
          if (epoch !== accountEpoch.current) return;
          setPassage(result.passage);
          setPassageFile('웹 조사로 만든 새 지문');
          setWebSources(result.sources);
          setTitle(result.title);
        }}
      />
    </section>
  );
}
