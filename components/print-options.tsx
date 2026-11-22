'use client';

import { defaultLayoutProfile } from '@/lib/render/defaults';
import type { ExamV2 } from '@/lib/domain/exam-v2';
import type { LayoutProfile } from '@/lib/render/profile';

export type PrintOptionsValue = { settings: ExamV2['settings']; profile: LayoutProfile };
export function PrintOptions({
  value,
  onChange,
  layoutLocked = false,
  savedPage,
}: {
  value: PrintOptionsValue;
  onChange: (value: PrintOptionsValue) => void;
  layoutLocked?: boolean;
  savedPage?: LayoutProfile['page'];
}) {
  const { settings, profile } = value;
  const setting = (patch: Partial<typeof settings>) =>
    onChange({ settings: { ...settings, ...patch }, profile });
  const layout = (patch: Partial<LayoutProfile>) =>
    onChange({ settings, profile: { ...profile, ...patch } });
  return (
    <details className="print-options">
      <summary>인쇄 설정</summary>
      <div className="print-option-grid">
        <label>
          학원명
          <input
            value={settings.academyName}
            maxLength={100}
            onChange={(event) => setting({ academyName: event.target.value })}
          />
        </label>
        <label>
          학년
          <select
            value={settings.grade}
            onChange={(event) => setting({ grade: Number(event.target.value) })}
          >
            {[1, 2, 3].map((grade) => (
              <option key={grade} value={grade}>
                {grade}학년
              </option>
            ))}
          </select>
        </label>
        <label>
          회차
          <input
            type="number"
            min={1}
            max={999}
            value={settings.round}
            onChange={(event) => {
              const round = Number(event.target.value);
              if (Number.isInteger(round) && round >= 1 && round <= 999) setting({ round });
            }}
          />
        </label>
        <label>
          용지
          <select
            disabled={layoutLocked}
            aria-label="용지"
            value={layoutLocked ? 'saved' : settings.paper}
            onChange={(event) => {
              const paper = event.target.value as 'A4' | 'B4';
              onChange({
                settings: { ...settings, paper },
                profile: {
                  ...profile,
                  page: {
                    ...profile.page,
                    widthMm: paper === 'B4' ? 257 : 210,
                    heightMm: paper === 'B4' ? 364 : 297,
                  },
                },
              });
            }}
          >
            {layoutLocked ? (
              <option value="saved">
                {savedPage ? `${savedPage.widthMm} × ${savedPage.heightMm}mm` : '저장한 양식'}
              </option>
            ) : (
              <>
                <option value="A4">A4</option>
                <option value="B4">B4 (257 × 364mm)</option>
              </>
            )}
          </select>
        </label>
        <label>
          단 수
          <select
            disabled={layoutLocked}
            value={settings.columns}
            onChange={(event) => {
              const count = Number(event.target.value) as 1 | 2;
              onChange({
                settings: { ...settings, columns: count },
                profile: { ...profile, columns: { ...profile.columns, count } },
              });
            }}
          >
            <option value={1}>1단</option>
            <option value={2}>2단</option>
          </select>
        </label>
        <label>
          양식
          <select
            disabled={layoutLocked}
            value={profile.family}
            onChange={(event) => {
              const family = event.target.value as LayoutProfile['family'];
              const nextSettings = {
                ...settings,
                columns: (family === 'worksheet' ? 1 : 2) as 1 | 2,
              };
              onChange({
                settings: nextSettings,
                profile: defaultLayoutProfile(nextSettings, family),
              });
            }}
          >
            <option value="mock">모의고사</option>
            <option value="worksheet">학습지</option>
          </select>
        </label>
        <label className="print-check">
          <input
            type="checkbox"
            disabled={layoutLocked}
            checked={settings.showPoints}
            onChange={(event) =>
              onChange({
                settings: { ...settings, showPoints: event.target.checked },
                profile: {
                  ...profile,
                  points: { ...profile.points, format: event.target.checked ? '[n점]' : 'none' },
                },
              })
            }
          />
          배점 표시
        </label>
        <label className="print-check">
          <input
            type="checkbox"
            disabled={layoutLocked}
            checked={profile.studentBox.show}
            onChange={(event) =>
              layout({ studentBox: { ...profile.studentBox, show: event.target.checked } })
            }
          />
          학생 정보란 표시
        </label>
        <fieldset disabled={layoutLocked}>
          <legend>학생 정보 항목</legend>
          {(
            [
              ['class', '반'],
              ['number', '번호'],
              ['name', '이름'],
            ] as const
          ).map(([field, label]) => (
            <label className="print-check" key={field}>
              <input
                type="checkbox"
                checked={profile.studentBox.fields.includes(field)}
                onChange={(event) =>
                  layout({
                    studentBox: {
                      ...profile.studentBox,
                      fields: event.target.checked
                        ? [...profile.studentBox.fields, field]
                        : profile.studentBox.fields.filter((item) => item !== field),
                    },
                  })
                }
              />
              {label}
            </label>
          ))}
        </fieldset>
      </div>
      <p>인쇄 설정은 이 브라우저에 저장되며 시험지 원본은 바뀌지 않습니다.</p>
    </details>
  );
}
