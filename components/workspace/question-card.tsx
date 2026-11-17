'use client';
import { useState } from 'react';
import { Check, Pencil } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Checkbox } from '@/components/ui/checkbox';
import { toast } from 'sonner';
import { typeLabel, validQuestion, type Question } from '@/lib/exam';

export function QuestionCard({
  q,
  index,
  update,
}: {
  q: Question;
  index: number;
  update: (patch: Partial<Question>) => void;
}) {
  const [editing, setEditing] = useState(false);
  return (
    <section className={'question-card ' + (q.reviewed ? 'is-reviewed' : '')}>
      <header>
        <div>
          <span className="question-number">{String(q.number ?? index + 1).padStart(2, '0')}</span>
          <span className="type-tag">{typeLabel(q.type)}</span>
        </div>
        <Button variant="ghost" onClick={() => setEditing(!editing)}>
          {editing ? <Check size={17} /> : <Pencil size={17} />}{' '}
          {editing ? '수정 닫기' : '문항 수정'}
        </Button>
      </header>
      {editing ? (
        <div className="question-editor">
          <label>
            문제
            <Textarea value={q.prompt} onChange={(e) => update({ prompt: e.target.value })} />
          </label>
          <label>
            지문
            <Textarea
              className="edit-passage"
              value={q.passage}
              onChange={(e) => update({ passage: e.target.value })}
            />
          </label>
          {q.choices.map((c, j) => (
            <label key={j}>
              보기 {j + 1}
              <Input
                value={c}
                onChange={(e) =>
                  update({ choices: q.choices.map((v, k) => (j === k ? e.target.value : v)) })
                }
              />
            </label>
          ))}
          <label>
            {q.choices.length ? '정답 번호 (1~5)' : '예시 답안'}
            <Input value={q.answer} onChange={(e) => update({ answer: e.target.value })} />
          </label>
          <label>
            해설
            <Textarea
              value={q.explanation}
              onChange={(e) => update({ explanation: e.target.value })}
            />
          </label>
          <label>
            지문 근거
            <Textarea value={q.evidence} onChange={(e) => update({ evidence: e.target.value })} />
          </label>
        </div>
      ) : (
        <>
          <h3>{q.prompt}</h3>
          <div className="question-passage">{q.passage}</div>
          {q.choices.length > 0 && (
            <ol className="choices">
              {q.choices.map((c, j) => (
                <li key={j}>
                  <span>{['①', '②', '③', '④', '⑤'][j]}</span>
                  {c}
                </li>
              ))}
            </ol>
          )}
          <div className="answer-panel">
            <p>
              <strong>정답</strong>
              <span>{q.answer}</span>
            </p>
            <p>
              <strong>해설</strong>
              <span>{q.explanation}</span>
            </p>
            <p>
              <strong>근거</strong>
              <span className="evidence">{q.evidence}</span>
            </p>
          </div>
        </>
      )}
      <label className="review-check">
        <Checkbox
          checked={q.reviewed}
          onCheckedChange={(checked) => {
            if (checked && !validQuestion(q)) {
              toast.error('빈 항목, 중복 보기 또는 정답 번호를 확인해 주세요.');
              return;
            }
            update({ reviewed: !!checked });
          }}
        />{' '}
        문제·정답·해설을 확인했어요
      </label>
      {!validQuestion(q) && (
        <p className="error-text">입력이 비어 있거나 문항 형식이 올바르지 않습니다.</p>
      )}
    </section>
  );
}
