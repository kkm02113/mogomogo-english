'use client';
import {
  BookOpen,
  FolderOpen,
  Download,
  LoaderCircle,
  ArrowLeft,
  Eye,
  TriangleAlert,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { toast } from 'sonner';
import { validQuestion, canExport } from '@/lib/exam';
import { useWorkspace } from './workspace-provider';

import { QuestionCard } from './question-card';
export function ReviewScreen() {
  const {
    setView,
    exam,
    setExam,
    save,
    saving,
    reviewed,
    referenceNames,
    updateQuestion,
    setPreview,
    generationNotice,
    mockDraft,
  } = useWorkspace();
  if (!exam) return null;
  const receipt = mockDraft.result?.examId === exam.id ? mockDraft.result : undefined;
  const notice =
    generationNotice ||
    (receipt?.failed
      ? `${receipt.expected}문항 중 ${receipt.generated}문항만 생성했습니다. 실패 ${receipt.failed}문항은 구성표를 확인하고 다시 생성해 주세요.`
      : exam.generation?.model.startsWith('mock/')
        ? '합성 예시 문항입니다. 입력 지문의 실제 출제 결과가 아닙니다. 모든 문항과 경고를 확인해 주세요.'
        : '');
  return (
    <>
      <button className="back-link" onClick={() => setView('create')}>
        <ArrowLeft size={17} /> 문제 만들기로
      </button>
      <div className="review-heading">
        <div>
          <p className="eyebrow">문항 검토·수정</p>
          <Input
            className="title-input"
            aria-label="시험지 제목"
            value={exam.title}
            maxLength={100}
            onChange={(e) => setExam({ ...exam, title: e.target.value })}
          />
          <p>정답과 근거를 살펴보고, 우리 반에 맞게 다듬어 주세요.</p>
        </div>
        <Button variant="outline" onClick={save} disabled={saving}>
          {saving ? <LoaderCircle className="spin" size={18} /> : <FolderOpen size={18} />} 내
          시험지에 저장
        </Button>
      </div>
      {!!notice && (
        <div className="info-banner" role="status">
          <BookOpen size={21} />
          <p>{notice}</p>
        </div>
      )}
      {exam.sample && (
        <div className="info-banner">
          <BookOpen size={21} />
          <div>
            <strong>미리 작성된 예시 시험지입니다.</strong>
            <p>
              입력한 지문으로 AI가 생성한 결과가 아닙니다. 수정·저장·PDF 기능을 체험할 수 있어요.
            </p>
          </div>
        </div>
      )}
      {exam.generation && (
        <div className="generation-meta">
          <strong>AI 초안 · {exam.generation.model}</strong>
          <span>
            참고 자료:{' '}
            {exam.generation.references.length
              ? exam.generation.references.map((ref, index) => (
                  <span key={index}>
                    {referenceNames[ref.documentId] || '삭제된 자료'}
                    {ref.page ? ` · ${ref.page}쪽` : ''}
                    {index < exam.generation!.references.length - 1 ? ', ' : ''}
                  </span>
                ))
              : '없음'}
          </span>
          {!!exam.generation.webSources?.length && (
            <span>
              웹 조사 출처:{' '}
              {exam.generation.webSources.map((source, index) => (
                <span key={source.url}>
                  <a href={source.url} target="_blank" rel="noopener noreferrer">
                    {source.title}
                  </a>
                  {index < exam.generation!.webSources!.length - 1 ? ', ' : ''}
                </span>
              ))}
            </span>
          )}
        </div>
      )}
      {!!exam.qualityWarnings?.length && (
        <section className="quality-panel">
          <h2>
            <TriangleAlert size={20} aria-hidden="true" />
            품질 검토 경고 {exam.qualityWarnings.filter((w) => !w.acknowledgedAt).length}건
          </h2>
          <p>정답·보기·근거를 직접 확인하고 필요한 내용을 수정한 뒤 각 경고를 확인해 주세요.</p>
          {exam.qualityWarnings.map((w) => (
            <article key={w.id}>
              <strong>
                {exam.questions.find((q) => q.id === w.questionId)?.number ??
                  exam.questions.findIndex((q) => q.id === w.questionId) + 1}
                번 · {w.reason}
              </strong>
              <p>{w.evidence}</p>
              <button
                type="button"
                disabled={
                  !!w.acknowledgedAt || !exam.questions.find((q) => q.id === w.questionId)?.reviewed
                }
                onClick={() =>
                  setExam((prev) =>
                    prev
                      ? {
                          ...prev,
                          qualityWarnings: prev.qualityWarnings?.map((item) =>
                            item.id === w.id
                              ? { ...item, acknowledgedAt: new Date().toISOString() }
                              : item,
                          ),
                        }
                      : prev,
                  )
                }
              >
                {w.acknowledgedAt ? '확인 완료' : '문항 검토 후 경고 확인'}
              </button>
            </article>
          ))}
        </section>
      )}
      <div className="review-toolbar">
        <div>
          <span className="review-count">
            {reviewed} / {exam.questions.length}
          </span>{' '}
          문항 검토 완료
        </div>
        <div>
          {exam.sample && (
            <Button
              variant="ghost"
              onClick={() => {
                if (!exam.questions.every(validQuestion)) {
                  toast.error('빈 항목이나 잘못된 정답을 먼저 수정해 주세요.');
                  return;
                }
                setExam({
                  ...exam,
                  questions: exam.questions.map((q) => ({ ...q, reviewed: true })),
                });
              }}
            >
              전체 검토 완료
            </Button>
          )}
          <Button variant="outline" disabled={!canExport(exam)} onClick={() => setPreview(true)}>
            <Eye size={18} /> PDF 미리보기
          </Button>
        </div>
      </div>
      <div className="question-stack">
        {exam.questions.map((q, i) => (
          <QuestionCard
            key={q.id}
            q={q}
            index={i}
            update={(patch) => updateQuestion(q.id, patch)}
          />
        ))}
      </div>
      <div className="review-bottom">
        <p>모든 문항을 확인한 뒤 PDF를 다운로드할 수 있어요.</p>
        <Button data-primary disabled={!canExport(exam)} onClick={() => setPreview(true)}>
          <Download size={18} /> 시험지 출력하기
        </Button>
      </div>
    </>
  );
}
