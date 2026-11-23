'use client';
import { effectiveSegments } from '@/lib/domain/question-body';
import { Check, Pencil, TriangleAlert } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Checkbox } from '@/components/ui/checkbox';
import { validQuestion, type Question, type QualityWarning } from '@/lib/exam';
import { isVisualQuestionType } from '@/lib/question-types/visual-data';
import { schoolAssessmentModel } from '@/lib/school/assessment-kind';

export function QuestionEditor({
  question: q,
  editing,
  onEdit,
  update,
  acknowledge,
  warnings,
  busy,
  modified,
  records,
}: {
  question: Question;
  editing: boolean;
  onEdit: () => void;
  update: (patch: Partial<Question>) => void;
  acknowledge: (id: string) => void;
  warnings: QualityWarning[];
  busy: boolean;
  modified: boolean;
  records: NonNullable<Question['verification']>[];
}) {
  const verification =
    records.find((record) => record.verdict === 'fail') ||
    records.find((record) => record.verdict === 'review') ||
    records[0];
  const source = q.sourceV2?.question;
  const rubric = source?.typeId === 'legacy' ? source.assessment?.rubric : undefined;
  const visual = source && isVisualQuestionType(source.typeId);
  const importedAssessment = source?.provenance?.model === schoolAssessmentModel;
  const evidenceLabel = visual ? '자료 근거' : '지문 근거';
  const structured =
    source &&
    source.typeId !== 'legacy' &&
    (['order', 'long_order', 'insertion', 'summary'].includes(source.typeId) ||
      effectiveSegments(source, q.sourceV2?.passage).some((s) => s.mark || s.style));
  return (
    <section
      className={'review-editor ' + (editing ? 'is-editing' : '')}
      role="region"
      aria-label="문항 편집"
    >
      <header>
        <h2>정답·해설·근거</h2>
        <Button variant="ghost" disabled={busy} onClick={onEdit}>
          {editing ? <Check size={17} /> : <Pencil size={17} />}{' '}
          {editing ? '수정 닫기' : '문항 수정'}
        </Button>
      </header>
      <fieldset disabled={busy}>
        {!!q.choices.length ? (
          <div className="review-answer-cards" role="group" aria-label="정답 지정">
            {q.choices.map((_, index) => (
              <button
                key={index}
                type="button"
                aria-label={`정답 ${index + 1}번`}
                aria-pressed={q.answer === String(index + 1)}
                onClick={() => {
                  if (q.answer !== String(index + 1)) update({ answer: String(index + 1) });
                }}
              >
                {['①', '②', '③', '④', '⑤'][index]}
              </button>
            ))}
          </div>
        ) : (
          <label>
            예시 답안
            <Input
              aria-label="예시 답안"
              value={q.answer}
              maxLength={16000}
              onChange={(e) => update({ answer: e.target.value })}
            />
          </label>
        )}
        <div className="answer-panel">
          <p>
            <strong>정답</strong>
            <span>{q.answer || '미입력'}</span>
          </p>
          <p>
            <strong>해설</strong>
            <span>{q.explanation || '미입력'}</span>
          </p>
          <p>
            <strong>근거</strong>
            <span>{q.evidence || '미입력'}</span>
          </p>
        </div>
        {rubric && (
          <div className="answer-panel" aria-label="채점 기준">
            <strong>채점 기준</strong>
            <ul className="list-disc pl-6">
              {rubric.map(({ points, criterion }, index) => (
                <li key={index}>
                  {points}점 · {criterion}
                </li>
              ))}
            </ul>
          </div>
        )}
        <div className="question-editor review-editor-fields">
          <label>
            문제
            <Textarea
              aria-label="문제"
              id={`review-prompt-${q.id}`}
              value={q.prompt}
              maxLength={16000}
              onChange={(e) => update({ prompt: e.target.value })}
            />
          </label>
          {visual ? (
            <p className="review-help">
              {source.typeId === 'chart' ? '도표는' : '안내문은'} 읽기 전용입니다. 내용을 바꾸려면
              예시 문항 다시 만들기를 사용해 주세요.
            </p>
          ) : (
            <label>
              지문
              <Textarea
                aria-label="지문"
                className="edit-passage"
                value={q.passage}
                maxLength={120000}
                readOnly={importedAssessment || !!structured}
                onChange={(e) => update({ passage: e.target.value })}
              />
            </label>
          )}
          {importedAssessment && (
            <p className="review-help">
              가져온 지문은 문항들이 함께 사용합니다. 지문을 고치려면 초안 파일을 수정해 다시
              가져오세요.
            </p>
          )}
          {!importedAssessment && !visual && structured && (
            <p className="review-help">
              구조화된 지문은 읽기 전용입니다. 내용 변경은 묶음 다시 만들기로 진행해 주세요.
            </p>
          )}
          {q.choices.map((choice, index) => (
            <label key={index}>
              보기 {index + 1}
              <Input
                aria-label={`보기 ${index + 1}`}
                value={choice}
                maxLength={2000}
                onChange={(e) =>
                  update({
                    choices: q.choices.map((value, current) =>
                      current === index ? e.target.value : value,
                    ),
                  })
                }
              />
            </label>
          ))}
          <label>
            해설
            <Textarea
              aria-label="해설"
              value={q.explanation}
              maxLength={16000}
              onChange={(e) => update({ explanation: e.target.value })}
            />
          </label>
          <label>
            {evidenceLabel}
            <Textarea
              aria-label={evidenceLabel}
              value={q.evidence}
              maxLength={400000}
              onChange={(e) => update({ evidence: e.target.value })}
            />
          </label>
        </div>
        <label className="review-check">
          <Checkbox
            checked={q.reviewed}
            disabled={!validQuestion(q)}
            onCheckedChange={(checked) => update({ reviewed: !!checked })}
          />{' '}
          문제·정답·해설을 확인했어요
        </label>
        {!validQuestion(q) && (
          <p role="alert" className="error-text">
            {importedAssessment
              ? '문항 형식과 답안 조건을 확인하고, 지문에 있는 근거를 입력해 주세요.'
              : '빈 항목·중복 보기·정답 번호와 문항 형식을 확인해 주세요.'}
          </p>
        )}
      </fieldset>
      <div className="review-verification" data-status>
        <strong>
          검증 결과:{' '}
          {modified
            ? q.reviewed
              ? '수정 문항 사람 검토 완료 · 자동 풀이 기록 참고'
              : '수정 후 사람 확인 필요'
            : verification?.verdict === 'pass'
              ? '독립 풀이 통과'
              : verification
                ? '사람 확인 필요'
                : '검증 기록 없음'}
        </strong>
        {records
          .flatMap((record) => record.votes)
          .map((vote, index) => (
            <p key={index}>
              {modified ? '저장된 독립 풀이' : '독립 풀이'} {index + 1}:{' '}
              {vote.kind === 'choice'
                ? vote.chosen
                  ? `${vote.chosen}번`
                  : '정답 확정 못함'
                : `${vote.spans?.length ?? 0}개 구간 · ${vote.sentenceIntact ? '원문 유지' : '원문 확인 필요'}`}
            </p>
          ))}
        {[...new Set(records.flatMap((record) => record.reasons))].map((reason) => (
          <p key={reason}>{reason}</p>
        ))}
      </div>
      {!!warnings.length && (
        <section className="review-question-warnings" aria-label="현재 문항 경고">
          <h3>
            <TriangleAlert size={18} /> 문항 경고 {warnings.filter((w) => !w.acknowledgedAt).length}
            건
          </h3>
          {warnings.map((w) => (
            <article key={w.id}>
              <strong>{w.reason}</strong>
              {w.evidence && <p>{w.evidence}</p>}
              <Button
                variant="outline"
                disabled={busy || !!w.acknowledgedAt || !q.reviewed || !validQuestion(q)}
                onClick={() => acknowledge(w.id)}
              >
                {w.acknowledgedAt ? '확인 완료' : '문항 검토 후 경고 확인'}
              </Button>
            </article>
          ))}
        </section>
      )}
    </section>
  );
}
