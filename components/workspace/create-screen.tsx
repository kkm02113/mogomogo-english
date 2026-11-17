'use client';
import { ArrowRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useWorkspace } from './workspace-provider';
import { useAccount } from './account-provider';

import { PassageSection } from './passage-section';
import { QuestionOptions } from './question-options';
import { CreateSummary } from './create-summary';

export function CreateScreen() {
  const { loadSample } = useWorkspace();
  const { ready } = useAccount();
  return (
    <>
      <div className="page-heading">
        <p className="eyebrow">고2 영어 수업 준비</p>
        <h1>모의고사 만들기</h1>
        <p>지문을 준비하고 유형을 선택해 문항을 만드세요.</p>
      </div>
      <div className="steps">
        <span className="current">
          <b>1</b> 지문과 유형 선택
        </span>
        <ArrowRight size={16} />
        <span>
          <b>2</b> 문항 검토·수정
        </span>
        <ArrowRight size={16} />
        <span>
          <b>3</b> 시험지 출력
        </span>
      </div>
      <div className="demo-start">
        {!ready && (
          <>
            <span>예시 시험지로 편집과 출력을 먼저 확인할 수 있습니다.</span>
            <Button variant="outline" onClick={loadSample}>
              예시 시험지 열기 <ArrowRight size={16} />
            </Button>
          </>
        )}
      </div>
      <div className="create-grid">
        <div className="form-stack">
          <PassageSection />
          <QuestionOptions />
        </div>
        <CreateSummary />
      </div>
    </>
  );
}
