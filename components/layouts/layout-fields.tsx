'use client';

import { confidenceLabels, type LayoutAnalysis } from '@/lib/format-import/layout-workspace';
import { LayoutHeadingFields } from './layout-heading-fields';
import type { LayoutProfile } from '@/lib/render/profile';

type Key = keyof typeof confidenceLabels;
type Rules = Pick<LayoutAnalysis, 'reviewFields' | 'measured'>;
type Field =
  | { path: string; type: 'number' | 'boolean' }
  | { path: string; type: 'select'; options: readonly (readonly [string | number, string])[] };

const fields: readonly Field[] = [
  { path: 'page.widthMm', type: 'number' },
  { path: 'page.heightMm', type: 'number' },
  ...(['top', 'bottom', 'left', 'right'] as const).map((side) => ({
    path: 'page.margin.' + side,
    type: 'number' as const,
  })),
  {
    path: 'columns.count',
    type: 'select',
    options: [
      [1, '1단'],
      [2, '2단'],
    ],
  },
  { path: 'columns.gapMm', type: 'number' },
  { path: 'columns.divider.show', type: 'boolean' },
  { path: 'columns.divider.widthPt', type: 'number' },
  { path: 'header.rule', type: 'boolean' },
  {
    path: 'type.body.family',
    type: 'select',
    options: [
      ['serif', '명조'],
      ['sans', '고딕'],
    ],
  },
  { path: 'type.body.sizePt', type: 'number' },
  { path: 'type.body.leading', type: 'number' },
  { path: 'type.stem.sizePt', type: 'number' },
  { path: 'type.stem.bold', type: 'boolean' },
  {
    path: 'type.number.format',
    type: 'select',
    options: [
      ['n.', '1.'],
      ['n)', '1)'],
      ['[n]', '[1]'],
    ],
  },
  { path: 'type.number.sizePt', type: 'number' },
  { path: 'type.number.bold', type: 'boolean' },
  { path: 'question.gapMm', type: 'number' },
  { path: 'question.keepGroupOnPage', type: 'boolean' },
  {
    path: 'choices.marker',
    type: 'select',
    options: [
      ['circled', '①'],
      ['paren', '(1)'],
      ['alpha', 'A'],
    ],
  },
  { path: 'choices.inlineMaxChars', type: 'number' },
  {
    path: 'points.format',
    type: 'select',
    options: [
      ['[n점]', '[2점]'],
      ['(n점)', '(2점)'],
      ['none', '표시 안 함'],
    ],
  },
  { path: 'groupHeader.boxed', type: 'boolean' },
  {
    path: 'gloss.align',
    type: 'select',
    options: [
      ['left', '왼쪽'],
      ['right', '오른쪽'],
    ],
  },
  { path: 'gloss.sizePt', type: 'number' },
  { path: 'boxes.givenSentence', type: 'boolean' },
  { path: 'boxes.summary', type: 'boolean' },
  { path: 'studentBox.show', type: 'boolean' },
  {
    path: 'footer.pageNumber',
    type: 'select',
    options: [
      ['n', '1'],
      ['n/total', '1/3'],
      ['- n -', '- 1 -'],
      ['none', '표시 안 함'],
    ],
  },
  {
    path: 'footer.align',
    type: 'select',
    options: [
      ['left', '왼쪽'],
      ['center', '가운데'],
      ['right', '오른쪽'],
    ],
  },
  { path: 'footer.sizePt', type: 'number' },
];
const extraLabels: Record<string, string> = {
  'studentBox.show': '학생 정보란 표시',
  'footer.pageNumber': '쪽 번호 표기',
  'footer.align': '쪽 번호 정렬',
  'footer.sizePt': '쪽 번호 크기',
};
function at(root: unknown, keys: string[]): unknown {
  return keys.reduce<unknown>((node, key) => (node as Record<string, unknown>)[key], root);
}

export function LayoutFields({
  profile,
  rules,
  onChange,
}: {
  profile: LayoutProfile;
  rules: Rules;
  onChange: (profile: LayoutProfile) => void;
}) {
  function change(path: string, value: string | number | boolean) {
    const next = structuredClone(profile);
    const keys = path.split('.');
    const key = keys.pop()!;
    (at(next, keys) as Record<string, unknown>)[key] = value;
    onChange(next);
  }
  function confidence(path: string) {
    const key = (
      path.startsWith('footer.') ? 'footer' : path.startsWith('studentBox.') ? 'studentBox' : path
    ) as Key;
    const score = profile.confidence[key];
    return (
      <>
        {typeof score === 'number' && (
          <small className={rules.reviewFields.includes(key) ? 'layout-low' : undefined}>
            {rules.reviewFields.includes(key) ? '확인 필요 · ' : ''}신뢰도 {Math.round(score * 100)}
            %
          </small>
        )}
        {Object.hasOwn(rules.measured, path) && (
          <small>
            측정 후보{' '}
            {rules.measured[path] === null
              ? '미측정'
              : typeof rules.measured[path] === 'boolean'
                ? rules.measured[path]
                  ? '있음'
                  : '없음'
                : rules.measured[path]}
          </small>
        )}
      </>
    );
  }
  function renderFields(list: readonly Field[]) {
    return list.map((field) => {
      const { path } = field;
      const value = at(profile, path.split('.'));
      const label = extraLabels[path] || confidenceLabels[path as Key];
      return (
        <label className={field.type === 'boolean' ? 'layout-toggle' : 'layout-field'} key={path}>
          <span>
            {label}
            {field.type === 'number' &&
              (path.includes('Mm') || path.includes('.margin.')
                ? ' (mm)'
                : path !== 'choices.inlineMaxChars'
                  ? ' (pt)'
                  : '')}
          </span>
          {field.type === 'number' ? (
            <input
              type="number"
              min={0}
              step="any"
              value={Number(value)}
              onChange={(event) => change(path, Number(event.target.value))}
            />
          ) : field.type === 'select' ? (
            <select
              value={String(value)}
              onChange={(event) =>
                change(
                  path,
                  typeof value === 'number' ? Number(event.target.value) : event.target.value,
                )
              }
            >
              {field.options.map(([option, name]) => (
                <option key={option} value={option}>
                  {name}
                </option>
              ))}
            </select>
          ) : (
            <input
              type="checkbox"
              checked={Boolean(value)}
              onChange={(event) => change(path, event.target.checked)}
            />
          )}
          {confidence(path)}
        </label>
      );
    });
  }
  return (
    <>
      <div className="layout-field-grid">{renderFields(fields.slice(0, 10))}</div>
      <details className="layout-details">
        <summary>글자·표기·머리말 보정</summary>
        <div className="layout-field-grid">{renderFields(fields.slice(10))}</div>
        <LayoutHeadingFields
          header={profile.header}
          studentBox={profile.studentBox}
          headerConfidence={confidence('header.lines')}
          studentConfidence={confidence('studentBox')}
          onHeader={(header) => onChange({ ...profile, header })}
          onStudentBox={(studentBox) => onChange({ ...profile, studentBox })}
        />
      </details>
    </>
  );
}
