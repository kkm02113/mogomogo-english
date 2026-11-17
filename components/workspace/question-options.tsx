'use client';
import { Checkbox } from '@/components/ui/checkbox';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
} from '@/components/ui/select';
import { questionTypes } from '@/lib/exam';
import { useWorkspace } from './workspace-provider';

export function QuestionOptions() {
  const { types, setTypes, difficulty, setDifficulty, count, setCount } = useWorkspace();
  return (
    <>
      {' '}
      <section className="panel">
        <div className="section-title">
          <span className="section-number">02</span>
          <div>
            <h2>어떤 유형을 연습할까요?</h2>
            <p>필요한 유형을 여러 개 선택할 수 있어요.</p>
          </div>
          <span className="selection-count">{types.length}개 선택</span>
        </div>
        <div className="type-grid">
          {questionTypes.map((t) => (
            <label className={'type-card ' + (types.includes(t.id) ? 'selected' : '')} key={t.id}>
              <div className="type-top">
                <span className="type-symbol">{t.symbol}</span>
                <Checkbox
                  checked={types.includes(t.id)}
                  onCheckedChange={(checked) =>
                    setTypes((prev) =>
                      checked ? [...prev, t.id] : prev.filter((id) => id !== t.id),
                    )
                  }
                  aria-label={t.label}
                />
              </div>
              <strong>{t.label}</strong>
              <small>{t.description}</small>
            </label>
          ))}
        </div>
      </section>
      <section className="panel">
        <div className="section-title">
          <span className="section-number">03</span>
          <div>
            <h2>마지막으로, 난이도와 문항 수</h2>
            <p>우리 반에 맞게 조절해 주세요.</p>
          </div>
        </div>
        <div className="options-row">
          <div>
            <label className="field-label">난이도</label>
            <RadioGroup className="difficulty" value={difficulty} onValueChange={setDifficulty}>
              {['기본', '보통', '심화'].map((d) => (
                <label className={difficulty === d ? 'active' : ''} key={d}>
                  <RadioGroupItem value={d} aria-label={d} />
                  {d}
                </label>
              ))}
            </RadioGroup>
          </div>
          <div>
            <label className="field-label" id="count-label">
              전체 문항 수
            </label>
            <Select value={count} onValueChange={setCount}>
              <SelectTrigger aria-labelledby="count-label">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {[3, 5, 10].map((n) => (
                  <SelectItem value={String(n)} key={n}>
                    {n}문항
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>
        {types.length > Number(count) && (
          <p className="error-text">선택한 유형 수보다 문항 수가 적어요.</p>
        )}
      </section>
    </>
  );
}
