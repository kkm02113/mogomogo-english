'use client';
import { TriangleAlert } from 'lucide-react';
import { useId } from 'react';
import { typeLabel, type Question } from '@/lib/exam';
import type { ChartData, NoticeData } from '@/lib/question-types/visual-data';
import { readingView, type ReadingRun } from '@/lib/review/reading';
import { schoolPhotoModel } from '@/lib/school/assessment-kind';

type VisualReading = ReturnType<typeof readingView>['visual'];

function visualText(runs: ReadingRun[] | undefined, fallback: string) {
  return (
    runs?.map((run, index) =>
      run.marked ? <mark key={index}>{run.text}</mark> : <span key={index}>{run.text}</span>,
    ) ?? fallback
  );
}

function ChartSource({ chart, reading }: { chart: ChartData; reading: VisualReading }) {
  const titleId = useId();
  const maximum = Math.max(...chart.rows.map((row) => row.value)) || 1;
  return (
    <figure className="review-visual review-chart" aria-labelledby={titleId}>
      <figcaption id={titleId}>{visualText(reading?.title, chart.title)}</figcaption>
      <dl>
        {chart.rows.map(({ label, value }, index) => (
          <div key={label}>
            <dt>{visualText(reading?.rows[index]?.label, label)}</dt>
            <dd>{visualText(reading?.rows[index]?.value, `${value} ${chart.unit}`)}</dd>
            <dd className="review-chart-bar" aria-hidden="true">
              <svg viewBox="0 0 100 8" preserveAspectRatio="none">
                <rect width={(value / maximum) * 100} height="8" />
              </svg>
            </dd>
          </div>
        ))}
      </dl>
    </figure>
  );
}

function NoticeSource({ notice, reading }: { notice: NoticeData; reading: VisualReading }) {
  const titleId = useId();
  return (
    <figure className="review-visual review-notice" aria-labelledby={titleId}>
      <figcaption id={titleId}>{visualText(reading?.title, notice.title)}</figcaption>
      <dl>
        {notice.items.map(({ label, value }, index) => (
          <div key={label}>
            <dt>{visualText(reading?.rows[index]?.label, label)}</dt>
            <dd>{visualText(reading?.rows[index]?.value, value)}</dd>
          </div>
        ))}
      </dl>
    </figure>
  );
}

export function QuestionReader({ question: q, index }: { question: Question; index: number }) {
  const reading = readingView(q);
  const source = q.sourceV2?.question;
  const schoolPhoto = source?.provenance?.model === schoolPhotoModel;
  const schoolWriting = schoolPhoto && q.choices.length === 0;
  const assessment = source?.typeId === 'legacy' ? source.assessment : undefined;
  const visual =
    source?.typeId === 'chart' ? (
      <ChartSource chart={source.data.chart} reading={reading.visual} />
    ) : source?.typeId === 'notice_mismatch' || source?.typeId === 'notice_match' ? (
      <NoticeSource notice={source.data.notice} reading={reading.visual} />
    ) : null;
  return (
    <section
      className="question-card review-reading"
      role="region"
      aria-label="문항 본문"
      data-review-current={q.id}
    >
      <header>
        <strong className="question-number">{q.number ?? index + 1}번</strong>
        <span className="type-tag">
          {assessment?.kind === 'short'
            ? '단답형'
            : assessment?.kind === 'written'
              ? '서술형'
              : schoolWriting
                ? '단어 배열'
                : typeLabel(q.type)}
        </span>
      </header>
      <h2 id="review-reading-heading" tabIndex={-1}>
        {q.prompt || '문제를 입력해 주세요.'}
      </h2>
      {assessment && (
        <ul className="list-disc pl-6" aria-label="답안 조건">
          {assessment.conditions.map((condition) => (
            <li key={condition}>{condition}</li>
          ))}
        </ul>
      )}
      {visual || (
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
      )}
      {!reading.found && (
        <p className="review-evidence-missing" data-status>
          <TriangleAlert size={18} />
          {schoolWriting
            ? '빈칸을 채운 원문 문장은 정답·해설·근거 영역에서 확인할 수 있습니다.'
            : visual
              ? '근거를 자료에서 찾지 못했습니다.'
              : '근거를 지문에서 찾지 못했습니다.'}
        </p>
      )}
      {!!q.choices.length && (
        <ol className={source?.typeId === 'chart' ? 'choices review-chart-statements' : 'choices'}>
          {q.choices.map((choice, index) => (
            <li key={index}>
              <span>{['①', '②', '③', '④', '⑤'][index]}</span> {choice}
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
