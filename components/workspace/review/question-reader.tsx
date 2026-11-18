'use client';
import { TriangleAlert } from 'lucide-react';
import { typeLabel, type Question } from '@/lib/exam';
import { readingView } from '@/lib/review/reading';

export function QuestionReader({ question: q, index }: { question: Question; index: number }) {
  const reading = readingView(q);
  return (
    <section
      className="question-card review-reading"
      role="region"
      aria-label="문항 본문"
      data-review-current={q.id}
    >
      <header>
        <strong className="question-number">{q.number ?? index + 1}번</strong>
        <span className="type-tag">{typeLabel(q.type)}</span>
      </header>
      <h2 id="review-reading-heading" tabIndex={-1}>
        {q.prompt || '문제를 입력해 주세요.'}
      </h2>
      <div className="question-passage">
        {reading.blocks.map((block, blockIndex) => (
          <div key={blockIndex} className="review-passage-block">
            {block.runs.map((run, index) => {
              const text = run.blank ? (
                <span aria-label="빈칸">________</span>
              ) : run.marked ? (
                <mark>{run.text}</mark>
              ) : (
                run.text
              );
              return run.underline ? <u key={index}>{text}</u> : <span key={index}>{text}</span>;
            })}
          </div>
        ))}
      </div>
      {!reading.found && (
        <p className="review-evidence-missing" data-status>
          <TriangleAlert size={18} />
          근거를 지문에서 찾지 못했습니다.
        </p>
      )}
      {!!q.choices.length && (
        <ol className="choices">
          {q.choices.map((choice, index) => (
            <li key={index}>
              <span>{['①', '②', '③', '④', '⑤'][index]}</span>
              {choice}
            </li>
          ))}
        </ol>
      )}
      <p className="review-reading-note">
        본문 검토 화면입니다. 실제 PDF는 문항 검토와 경고 확인을 마친 뒤 출력 화면에서 확인합니다.
      </p>
    </section>
  );
}
