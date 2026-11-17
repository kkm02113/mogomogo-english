'use client';
import { ArrowRight } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { samplePassage } from '@/lib/sample';
import { PassageUpload } from '@/components/passage-upload';
import { PassageResearch } from '@/components/passage-research';
import { useWorkspace } from './workspace-provider';
import { useAccount } from './account-provider';
import { usePassageScope } from './mock/use-passage-scope';
import { toast } from 'sonner';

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
    goLogin,
  } = useWorkspace();
  const { signedIn, ready, accountEpoch, passageSession } = useAccount();
  const getPassageEpoch = usePassageScope(accountEpoch);
  return (
    <section className="panel">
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
      <div className="passage-label">
        <label className="field-label" htmlFor="passage">
          {passageFile ? `${passageFile} · 지문 검토` : '지문 텍스트 직접 입력·붙여넣기'}
        </label>
        <button
          type="button"
          onClick={async () => {
            const epoch = getPassageEpoch();
            try {
              const text = await navigator.clipboard.readText();
              if (epoch !== getPassageEpoch()) return;
              if (text.length > 12000) {
                toast.info('12,000자 이하로 나눠서 붙여넣어 주세요.');
                return;
              }
              setPassage(text);
              setPassageFile('붙여넣은 지문');
              setWebSources([]);
            } catch {
              if (epoch === getPassageEpoch()) toast.info('입력창에 직접 붙여넣어 주세요.');
            }
          }}
        >
          붙여넣기
        </button>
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
      <PassageUpload
        onLogin={() => goLogin('mock')}
        key={`${signedIn ? 'signed-in' : 'guest'}-upload-${passageSession}`}
        signedIn={signedIn}
        getAccountEpoch={() => accountEpoch.current}
        getPassageEpoch={getPassageEpoch}
        onClear={() => {
          setPassage('');
          setPassageFile('');
          setWebSources([]);
        }}
        onOpenLibrary={() => setView('references')}
        onPassage={(text, filename, epoch) => {
          if (epoch !== getPassageEpoch()) return;
          setPassage(text);
          setPassageFile(filename);
          setWebSources([]);
          if (!title) setTitle(filename.replace(/\.[^.]+$/, ''));
        }}
      />
      <PassageResearch
        onLogin={() => goLogin('mock')}
        key={`${signedIn ? 'signed-in' : 'guest'}-research-${passageSession}`}
        signedIn={signedIn}
        getAccountEpoch={getPassageEpoch}
        ready={ready}
        seedText={passage}
        difficulty={difficulty}
        types={types}
        onPassage={(result, epoch) => {
          if (epoch !== getPassageEpoch()) return;
          setPassage(result.passage);
          setPassageFile('웹 조사로 만든 새 지문');
          setWebSources(result.sources);
          setTitle(result.title);
        }}
      />
      <p className="mock-help">
        학교 프로젝트에서 가져오기는 준비 중입니다. 파일·사진이나 기존 자료함을 이용해 주세요.
      </p>
    </section>
  );
}
