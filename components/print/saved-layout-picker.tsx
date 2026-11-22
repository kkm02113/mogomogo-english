'use client';

import Link from 'next/link';
import { Button } from '@/components/ui/button';
import type { SavedLayout } from '@/lib/format-import/layout-workspace';

export function SavedLayoutPicker({
  value,
  setOpen,
  layouts,
  loading,
  error,
  refresh,
  choose,
}: {
  value?: string;
  setOpen: (open: boolean) => void;
  layouts: SavedLayout[];
  loading: boolean;
  error: string;
  refresh: () => void;
  choose: (layout?: SavedLayout) => void;
}) {
  return (
    <details
      className="print-options print-saved-layouts"
      onToggle={(event) => setOpen(event.currentTarget.open)}
    >
      <summary>저장한 양식</summary>
      {loading && <p role="status">양식을 불러오는 중…</p>}
      {error && (
        <div role="alert">
          <p>{error}</p>
          <Button variant="outline" onClick={refresh}>
            다시 시도
          </Button>
        </div>
      )}
      <label className="layout-field">
        <span>출력 양식</span>
        <select
          aria-label="출력 양식"
          value={value ?? ''}
          onChange={(event) => choose(layouts.find((layout) => layout.id === event.target.value))}
        >
          <option value="">시험지 기본 양식</option>
          {value && !layouts.some((layout) => layout.id === value) && (
            <option value={value} disabled>
              현재 선택한 양식
            </option>
          )}
          {layouts.map(({ id, name }) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
        </select>
      </label>
      {value && <p>용지와 배치는 저장한 양식을 따릅니다.</p>}
      <Link className="secondary-link" href="/settings/layouts">
        내 양식 관리
      </Link>
    </details>
  );
}
