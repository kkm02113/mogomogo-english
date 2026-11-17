'use client';
import { ArrowRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useWorkspace } from './workspace-provider';

export function GuideScreen() {
  const { loadSample } = useWorkspace();
  return (
    <>
      <div className="page-heading">
        <p className="eyebrow">처음 오셨나요?</p>
        <h1>지문 한 편에서, 시험지 한 장까지.</h1>
        <p>선생님의 판단을 중심에 둔 세 단계입니다.</p>
      </div>
      <div className="guide-grid">
        {[
          [
            '01',
            '지문과 유형 선택',
            '파일·사진·텍스트로 지문을 준비하거나, EBSi 고2 기출을 웹에서 조사해 새 지문을 만드세요. 지문과 유형을 확인한 뒤 문항을 생성할 수 있어요.',
          ],
          [
            '02',
            '문항 검토·수정',
            '문제, 보기, 정답, 해설과 근거를 모두 확인하세요. 문항 수정을 누르면 직접 고칠 수 있어요. 수정한 문항은 다시 검토 표시해 주세요.',
          ],
          [
            '03',
            'A4 PDF 다운로드',
            '검토를 마치면 학생용 시험지와 교사용 정답·해설을 각각 다운로드하세요. 내 시험지에 저장하면 다른 기기에서도 다시 편집할 수 있어요.',
          ],
        ].map(([n, h, p]) => (
          <section className="panel" key={n}>
            <span className="guide-number">{n}</span>
            <h2>{h}</h2>
            <p>{p}</p>
          </section>
        ))}
      </div>
      <section className="panel guide-details">
        <h2>이번 프로토타입에서 가능한 것</h2>
        <p>여섯 가지 유형 · 문항 직접 수정 · 시험지 저장 · 한글이 포함된 A4 PDF</p>
        <h2>사용 전에 알아두세요</h2>
        <p>
          AI는 정답이 틀리거나 문항이 모호한 초안을 만들 수 있습니다. 실제 수업 전 선생님의 검토가
          필요해요. 고2 수준으로 생성하도록 설정되어 있으며, 2022 개정 교육과정 성취기준 자동 검증과
          교재 검색은 아직 제공하지 않습니다.
        </p>
        <p>
          사진 OCR과 AI 문항 생성 시 해당 자료·지문은 OpenRouter와 선택된 AI 제공자에게 전달됩니다.
          학생 개인정보를 제거하고 사용 권한이 있는 자료만 올려 주세요.
        </p>
        <p>
          예시 시험지는 로그인 없이 편집·출력할 수 있습니다. 시험지 저장과 자료 업로드에는 로그인이
          필요합니다. AI 사용량은 운영자가 설정한 전체 일일 한도 내에서 공유됩니다.
        </p>
        <Button variant="outline" onClick={loadSample}>
          예시로 시작하기 <ArrowRight size={17} />
        </Button>
      </section>
    </>
  );
}
