'use client';

import type { ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { headingTemplates } from '@/lib/format-import/layout-workspace';
import type { LayoutProfile } from '@/lib/render/profile';

type Header = LayoutProfile['header'];
type StudentBox = LayoutProfile['studentBox'];
const studentFields = [
  ['class', '반'],
  ['number', '번호'],
  ['name', '이름'],
] as const;

export function LayoutHeadingFields({
  header,
  studentBox,
  headerConfidence,
  studentConfidence,
  onHeader,
  onStudentBox,
}: {
  header: Header;
  studentBox: StudentBox;
  headerConfidence: ReactNode;
  studentConfidence: ReactNode;
  onHeader: (header: Header) => void;
  onStudentBox: (studentBox: StudentBox) => void;
}) {
  function lines(lines: Header['lines']) {
    onHeader({ ...header, lines });
  }
  function update(index: number, patch: Partial<Header['lines'][number]>) {
    lines(
      header.lines.map((line, position) => (position === index ? { ...line, ...patch } : line)),
    );
  }

  return (
    <>
      <fieldset className="layout-heading-fields">
        <legend>머리말 구성</legend>
        {headerConfidence}
        {header.lines.map((line, index) => (
          <div className="layout-field-grid" key={index}>
            <label className="layout-field">
              <span>{index + 1}번째 줄 내용</span>
              <select
                value={line.template}
                onChange={(event) => update(index, { template: event.target.value })}
              >
                {headingTemplates.map((template) => (
                  <option key={template}>{template}</option>
                ))}
              </select>
            </label>
            <label className="layout-field">
              <span>{index + 1}번째 줄 정렬</span>
              <select
                value={line.align}
                onChange={(event) =>
                  update(index, { align: event.target.value as typeof line.align })
                }
              >
                <option value="left">왼쪽</option>
                <option value="center">가운데</option>
                <option value="right">오른쪽</option>
              </select>
            </label>
            <label className="layout-field">
              <span>{index + 1}번째 줄 크기 (pt)</span>
              <input
                type="number"
                min={1}
                step="any"
                value={line.sizePt}
                onChange={(event) => update(index, { sizePt: Number(event.target.value) })}
              />
            </label>
            <Button
              type="button"
              variant="outline"
              onClick={() => lines(header.lines.filter((_, position) => index !== position))}
            >
              {index + 1}번째 줄 삭제
            </Button>
          </div>
        ))}
        <Button
          type="button"
          variant="outline"
          disabled={header.lines.length >= 8}
          onClick={() =>
            lines([...header.lines, { align: 'center', sizePt: 11.5, template: '{학원명}' }])
          }
        >
          머리말 줄 추가
        </Button>
        <small>원본 머리말 대신 시험지 제목과 출력 설정을 사용합니다.</small>
      </fieldset>
      <fieldset className="layout-heading-fields" disabled={!studentBox.show}>
        <legend>학생 정보 항목</legend>
        {studentConfidence}
        {studentFields.map(([field, label]) => (
          <label className="layout-toggle" key={field}>
            <input
              type="checkbox"
              checked={studentBox.fields.includes(field)}
              onChange={(event) =>
                onStudentBox({
                  ...studentBox,
                  fields: event.target.checked
                    ? [...studentBox.fields, field]
                    : studentBox.fields.filter((item) => item !== field),
                })
              }
            />
            <span>{label}</span>
          </label>
        ))}
      </fieldset>
    </>
  );
}
