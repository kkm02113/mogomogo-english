'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { useAccount } from '@/components/workspace/account-provider';
import {
  layoutQuota,
  layoutUploadBytes,
  type LayoutAnalysis,
  type SaveLayout,
} from '@/lib/format-import/layout-workspace';
import { LayoutEditor } from './layout-editor';
import { layoutJson, layoutRequest, useSavedLayouts } from './layout-client';
import { deletePreviewLayout, savePreviewLayout } from '@/lib/preview/browser-store';

async function encodeFile(file: File) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(',')[1] || '');
    reader.onerror = () => reject(new Error('파일을 열 수 없습니다.'));
    reader.readAsDataURL(file);
  });
}

export function LayoutScreen() {
  const { signedIn, loaded, accountEpoch, preview } = useAccount();
  const saved = useSavedLayouts();
  const [file, setFile] = useState<File>();
  const [fileRevision, setFileRevision] = useState(0);
  const [paper, setPaper] = useState<'' | 'A4' | 'B4'>('');
  const [rights, setRights] = useState(false);
  const [draft, setDraft] = useState<{ analysis: LayoutAnalysis; id: string }>();
  const [pending, setPending] = useState<{ kind: 'analyze' | 'save' | 'remove'; epoch: number }>();
  const [confirmDelete, setConfirmDelete] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const operation = useRef<AbortController | undefined>(undefined);
  useEffect(() => () => operation.current?.abort(), []);
  const busy = pending?.epoch === accountEpoch.current ? pending.kind : undefined;

  async function run(
    kind: 'analyze' | 'save' | 'remove',
    execute: (signal: AbortSignal) => Promise<void>,
  ) {
    operation.current?.abort();
    const controller = new AbortController();
    const epoch = accountEpoch.current;
    const current = () => !controller.signal.aborted && epoch === accountEpoch.current;
    operation.current = controller;
    setPending({ kind, epoch });
    setError('');
    setMessage('');
    try {
      await execute(controller.signal);
    } catch (error) {
      if (current()) setError(error instanceof Error ? error.message : '다시 시도해 주세요.');
    } finally {
      if (current()) setPending(undefined);
    }
  }

  function analyze() {
    if (!file || !rights || busy) return;
    if (file.size > layoutUploadBytes || !file.size) {
      setError('3MB 이하의 PDF 또는 사진을 선택해 주세요.');
      return;
    }
    const selected = file;
    setDraft(undefined);
    const epoch = accountEpoch.current;
    void run('analyze', async (signal) => {
      const file = await encodeFile(selected);
      if (signal.aborted || epoch !== accountEpoch.current) return;
      const result = await layoutRequest<LayoutAnalysis>(
        '/analyze',
        layoutJson('POST', { file, paper: paper || undefined, rightsConfirmed: true }, signal),
      );
      if (!signal.aborted && epoch === accountEpoch.current)
        setDraft({ analysis: result, id: crypto.randomUUID() });
    });
  }

  function save(value: SaveLayout) {
    const epoch = accountEpoch.current;
    void run('save', async (signal) => {
      if (preview) savePreviewLayout(value);
      else await layoutRequest('', layoutJson('POST', value, signal));
      if (signal.aborted || epoch !== accountEpoch.current) return;
      setDraft(undefined);
      setFile(undefined);
      setRights(false);
      setFileRevision((revision) => revision + 1);
      setMessage('양식을 저장했습니다. 시험지 출력에서 선택할 수 있습니다.');
      saved.refresh();
    });
  }

  function remove(id: string) {
    const epoch = accountEpoch.current;
    void run('remove', async (signal) => {
      if (preview) deletePreviewLayout(id);
      else await layoutRequest('', layoutJson('DELETE', { id }, signal));
      if (signal.aborted || epoch !== accountEpoch.current) return;
      setConfirmDelete('');
      setMessage('양식을 삭제했습니다.');
      saved.refresh();
    });
  }

  return (
    <section className="layout-screen">
      <Link href="/settings" className="back-link">
        설정으로 돌아가기
      </Link>
      <div className="page-heading">
        <h1>시험지 양식 가져오기</h1>
        <p>PDF나 사진에서 여백과 배치를 읽어 내 양식으로 저장합니다.</p>
      </div>
      {!loaded ? (
        <p role="status">계정 확인 중…</p>
      ) : !signedIn ? (
        <div className="layout-panel">
          <p>양식을 분석하고 저장하려면 로그인해 주세요.</p>
          <Link className="primary-link" href="/login?next=/settings/layouts">
            로그인
          </Link>
        </div>
      ) : (
        <>
          <form
            className="layout-panel layout-upload"
            onSubmit={(event) => {
              event.preventDefault();
              analyze();
            }}
          >
            <h2>원본 선택</h2>
            <label className="layout-field">
              <span>PDF 또는 사진</span>
              <input
                key={fileRevision}
                type="file"
                accept=".pdf,.png,.jpg,.jpeg,.webp"
                disabled={!!busy}
                onChange={(event) => {
                  setFile(event.target.files?.[0]);
                  setRights(false);
                  setDraft(undefined);
                  setError('');
                  setMessage('');
                }}
              />
            </label>
            <small>PDF·PNG·JPEG·WebP, 파일 3MB 이하 · PDF 20쪽 이하</small>
            <label className="layout-field">
              <span>사진의 실제 용지</span>
              <select
                value={paper}
                disabled={!!busy}
                onChange={(event) => setPaper(event.target.value as typeof paper)}
              >
                <option value="">모르면 A4로 추정</option>
                <option value="A4">A4</option>
                <option value="B4">B4</option>
              </select>
            </label>
            <label className="layout-toggle">
              <input
                type="checkbox"
                checked={rights}
                disabled={!!busy}
                onChange={(event) => setRights(event.target.checked)}
              />
              <span>이 자료를 양식 측정에 사용할 권한이 있습니다.</span>
            </label>
            <Button
              type="submit"
              data-primary={!draft || undefined}
              disabled={!file || !rights || !!busy}
            >
              {busy === 'analyze' ? '양식 분석 중…' : '양식 분석'}
            </Button>
          </form>
          {error && (
            <p className="layout-error" role="alert">
              {error}
            </p>
          )}
          {message && (
            <p className="layout-note" role="status">
              {message}
            </p>
          )}
          {draft && (
            <LayoutEditor
              key={draft.id}
              analysis={draft.analysis}
              draftId={draft.id}
              busy={!!busy}
              save={save}
            />
          )}
          <section className="layout-panel" aria-labelledby="saved-layouts-title">
            <h2 id="saved-layouts-title">내 양식</h2>
            {saved.loading ? (
              <p role="status">저장한 양식을 불러오는 중…</p>
            ) : saved.error ? (
              <div role="alert">
                <p>{saved.error}</p>
                <Button variant="outline" onClick={saved.refresh}>
                  다시 시도
                </Button>
              </div>
            ) : (
              <>
                <p>
                  {saved.layouts.length} / {layoutQuota}개
                </p>
                {!saved.layouts.length ? (
                  <p>저장한 양식이 없습니다.</p>
                ) : (
                  <ul className="layout-list">
                    {saved.layouts.map(({ id, name, profile }) => (
                      <li key={id}>
                        <div>
                          <strong>{name}</strong>
                          <p>
                            {profile.page.widthMm} × {profile.page.heightMm}mm ·{' '}
                            {profile.columns.count}단
                          </p>
                        </div>
                        {confirmDelete === id ? (
                          <div className="layout-list-actions">
                            <Button
                              variant="outline"
                              disabled={!!busy}
                              onClick={() => setConfirmDelete('')}
                            >
                              취소
                            </Button>
                            <Button
                              variant="destructive"
                              disabled={!!busy}
                              onClick={() => remove(id)}
                            >
                              삭제 확인
                            </Button>
                          </div>
                        ) : (
                          <Button
                            variant="outline"
                            disabled={!!busy}
                            aria-label={name + ' 삭제'}
                            onClick={() => setConfirmDelete(id)}
                          >
                            삭제
                          </Button>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </>
            )}
          </section>
        </>
      )}
    </section>
  );
}
