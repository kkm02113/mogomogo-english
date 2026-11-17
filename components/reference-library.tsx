'use client';
import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { uploadReferenceFile } from '@/lib/references/client-upload';
import { makeTextReferenceFile } from '@/lib/references/text-file';
import { questionTypes } from '@/lib/exam';
import type { ReferenceParagraph, ReferenceDocument, ReferenceHit } from '@/lib/references/types';

type ListedReference = Pick<
  ReferenceDocument,
  'id' | 'filename' | 'status' | 'createdAt' | 'questionTypes'
>;
async function request<T = unknown>(url: string, options?: RequestInit): Promise<T> {
  const response = await fetch(url, options);
  const data = (await response.json()) as T & { error?: string };
  if (!response.ok) throw new Error(data.error || '요청을 처리하지 못했습니다.');
  return data;
}

export function ReferenceLibrary({ signedIn }: { signedIn: boolean }) {
  const [items, setItems] = useState<ListedReference[]>([]);
  const [file, setFile] = useState<File | null>(null);
  const [textTitle, setTextTitle] = useState('');
  const [textBody, setTextBody] = useState('');
  const [rights, setRights] = useState(false);
  const [paragraphs, setParagraphs] = useState<ReferenceParagraph[]>([]);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [currentId, setCurrentId] = useState<string | null>(null);
  const [types, setTypes] = useState<string[]>([]);
  const [query, setQuery] = useState('');
  const [hits, setHits] = useState<ReferenceHit[]>([]);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('');
  const reload = useCallback(async () => {
    if (!signedIn) return;
    try {
      const data = await request<{ documents: ListedReference[] }>('/api/references');
      setItems(data.documents);
    } catch (error) {
      setStatus((error as Error).message);
    }
  }, [signedIn]);
  useEffect(() => {
    queueMicrotask(() => {
      void reload();
    });
  }, [reload]);

  async function upload(selectedFile: File | null = file) {
    if (!selectedFile || !rights) {
      setStatus('자료 보관·AI 참고 전송 권한을 확인해 주세요.');
      return;
    }
    setBusy(true);
    setStatus('업로드 권한을 준비하고 있어요…');
    try {
      const extracted = await uploadReferenceFile(selectedFile, setStatus);
      setCurrentId(extracted.id);
      setParagraphs(extracted.paragraphs);
      setWarnings(extracted.warnings);
      setStatus('추출한 문단을 확인하고 필요 없는 내용은 지우거나 수정해 주세요.');
      await reload();
    } catch (error) {
      setStatus((error as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function uploadText() {
    try {
      await upload(makeTextReferenceFile(textTitle, textBody));
    } catch (error) {
      setStatus((error as Error).message);
    }
  }

  async function reopen(id: string) {
    setBusy(true);
    try {
      const extracted = await request<{ paragraphs: ReferenceParagraph[]; warnings: string[] }>(
        `/api/references/${id}/extract`,
        { method: 'POST' },
      );
      setCurrentId(id);
      setParagraphs(extracted.paragraphs);
      setWarnings(extracted.warnings);
      setStatus('문단을 검토하고 자료함에 등록해 주세요.');
    } catch (error) {
      setStatus((error as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function approve() {
    if (!currentId) return;
    setBusy(true);
    try {
      await request(`/api/references/${currentId}/approve`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ rightsConfirmed: rights, questionTypes: types, paragraphs }),
      });
      setParagraphs([]);
      setCurrentId(null);
      setFile(null);
      setTextTitle('');
      setTextBody('');
      setWarnings([]);
      setStatus('자료함에 등록했습니다. 이제 AI 생성 시 문항 형식 참고로만 사용합니다.');
      await reload();
    } catch (error) {
      setStatus((error as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function remove(id: string) {
    if (!confirm('이 자료를 삭제할까요? 검색에서도 즉시 제외됩니다.')) return;
    setBusy(true);
    try {
      await request(`/api/references?id=${encodeURIComponent(id)}`, { method: 'DELETE' });
      setStatus('자료를 삭제했습니다.');
      await reload();
    } catch (error) {
      setStatus((error as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function search() {
    if (!query.trim()) {
      setHits([]);
      return;
    }
    setBusy(true);
    try {
      const result = await request<{ hits: ReferenceHit[] }>(
        `/api/references?query=${encodeURIComponent(query.trim())}`,
      );
      setHits(result.hits);
      setStatus(
        result.hits.length
          ? `${result.hits.length}개 문단을 찾았습니다.`
          : '일치하는 승인 자료가 없습니다.',
      );
    } catch (error) {
      setStatus((error as Error).message);
    } finally {
      setBusy(false);
    }
  }

  if (!signedIn)
    return (
      <section className="panel reference-panel">
        <h1>교사 자료함</h1>
        <p>로그인하면 지문·시험 파일을 비공개로 보관하고 문제 생성에 참고할 수 있습니다.</p>
        <Link data-primary className="reference-primary" href="/login">
          로그인하기
        </Link>
      </section>
    );
  return (
    <div className="reference-library">
      <div className="page-heading">
        <p className="eyebrow">나만의 자료 보관함</p>
        <h1>교사 자료함</h1>
        <p>파일·사진·텍스트를 등록한 뒤 문단을 직접 확인하고 승인해 주세요.</p>
      </div>
      <section className="panel reference-panel">
        <h2>자료 등록</h2>
        <p>
          파일·사진을 올리거나 텍스트를 붙여넣으세요. 검토 후 승인한 문단만 AI 생성에 참고합니다.
          PDF, DOCX, TXT, HWPX는 20MB, JPG, PNG, WebP 사진은 8MB · 최대 30개입니다. 사진과 스캔
          PDF(최대 10쪽)는 AI OCR로 읽으며 일일 AI 사용량에 포함됩니다.
        </p>
        <input
          type="file"
          accept=".pdf,.docx,.txt,.hwpx,.jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
          onChange={(event) => setFile(event.target.files?.[0] || null)}
          aria-label="자료 파일 또는 사진 선택"
        />
        <label className="reference-rights">
          <input
            type="checkbox"
            checked={rights}
            onChange={(event) => setRights(event.target.checked)}
          />
          <span>이 자료의 보관과 AI 참고 전송 권한이 있으며, 학생 개인정보는 제거하겠습니다.</span>
        </label>
        <button
          className="reference-primary"
          data-primary={(!paragraphs.length && textBody.trim().length < 10) || undefined}
          type="button"
          disabled={!file || !rights || busy}
          onClick={() => upload()}
        >
          {busy ? '처리 중…' : '파일 업로드·텍스트 추출'}
        </button>
        <div className="reference-paste">
          <strong>텍스트 직접 등록</strong>
          <label htmlFor="reference-text-title">자료 제목</label>
          <input
            id="reference-text-title"
            value={textTitle}
            maxLength={170}
            onChange={(event) => setTextTitle(event.target.value)}
            placeholder="예: 사회·과학 독해 지문"
          />
          <label htmlFor="reference-text-body">자료 텍스트</label>
          <textarea
            id="reference-text-body"
            value={textBody}
            maxLength={200000}
            onChange={(event) => setTextBody(event.target.value)}
            placeholder="영어 지문, 시험 관련 설명, 출제 형식 등을 붙여넣으세요."
          />
          <small>
            {textBody.length.toLocaleString()} / 200,000자 · 등록 전 문단을 다시 검토할 수 있습니다.
          </small>
          <button
            className="reference-primary"
            data-primary={(!paragraphs.length && textBody.trim().length >= 10) || undefined}
            type="button"
            disabled={!rights || busy || textBody.trim().length < 10}
            onClick={uploadText}
          >
            텍스트 검토·등록 준비
          </button>
        </div>
        {status && (
          <p role="status" className="reference-status">
            {status}
          </p>
        )}
      </section>
      {!!paragraphs.length && (
        <section className="panel reference-panel">
          <h2>추출 내용 검토</h2>
          <p>
            정답표, 개인정보, 섞인 지문을 삭제하거나 수정하세요. 승인 전에는 AI 검색에 사용되지
            않습니다.
          </p>
          {warnings.map((warning, index) => (
            <p className="reference-warning" key={index}>
              {warning}
            </p>
          ))}
          <div className="reference-paragraphs">
            {paragraphs.map((paragraph, index) => (
              <div className="reference-paragraph" key={paragraph.ordinal}>
                <div>
                  <strong>
                    {paragraph.page ? `${paragraph.page}쪽 · ` : ''}문단 {index + 1}
                  </strong>
                  <button
                    type="button"
                    onClick={() =>
                      setParagraphs((previous) =>
                        previous.filter((_, position) => position !== index),
                      )
                    }
                  >
                    문단 제외
                  </button>
                </div>
                <textarea
                  value={paragraph.text}
                  maxLength={10000}
                  onChange={(event) =>
                    setParagraphs((previous) =>
                      previous.map((item, position) =>
                        position === index ? { ...item, text: event.target.value } : item,
                      ),
                    )
                  }
                />
              </div>
            ))}
          </div>
          <fieldset className="reference-types">
            <legend>참고할 문항 유형</legend>
            {questionTypes.map((type) => (
              <label key={type.id}>
                <input
                  type="checkbox"
                  checked={types.includes(type.id)}
                  onChange={(event) =>
                    setTypes((previous) =>
                      event.target.checked
                        ? [...previous, type.id]
                        : previous.filter((item) => item !== type.id),
                    )
                  }
                />
                {type.label}
              </label>
            ))}
          </fieldset>
          <button
            className="reference-primary"
            data-primary
            type="button"
            disabled={busy || !rights || !paragraphs.length}
            onClick={approve}
          >
            검토한 내용으로 자료함에 등록
          </button>
        </section>
      )}
      <section className="panel reference-panel">
        <h2>
          등록 자료 <span>{items.length}</span>
        </h2>
        {items.length ? (
          <ul className="reference-list">
            {items.map((item) => (
              <li key={item.id}>
                <div>
                  <strong>{item.filename}</strong>
                  <small>
                    {item.status === 'approved'
                      ? '등록 완료'
                      : item.status === 'deleting'
                        ? '삭제 재시도 필요'
                        : item.status === 'failed'
                          ? '추출 실패'
                          : '승인 대기'}
                  </small>
                </div>
                <div>
                  {item.status !== 'approved' && item.status !== 'deleting' && (
                    <button type="button" disabled={busy} onClick={() => reopen(item.id)}>
                      다시 추출
                    </button>
                  )}
                  <button type="button" disabled={busy} onClick={() => remove(item.id)}>
                    삭제
                  </button>
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <p>아직 등록한 자료가 없습니다.</p>
        )}
      </section>
      <section className="panel reference-panel">
        <h2>승인 자료 검색</h2>
        <p>
          승인한 자료의 문단만 검색합니다. AI 생성에서도 이 검색 결과를 문항 형식 참고로 사용합니다.
        </p>
        <div className="reference-search">
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            maxLength={500}
            placeholder="예: evidence, learning, community"
            aria-label="자료 검색어"
          />
          <button type="button" disabled={busy} onClick={search}>
            검색
          </button>
        </div>
        {hits.length > 0 && (
          <ul className="reference-hits">
            {hits.map((hit, index) => (
              <li key={`${hit.documentId}-${index}`}>
                <strong>
                  {hit.filename}
                  {hit.page ? ` · ${hit.page}쪽` : ''}
                </strong>
                <p>{hit.text}</p>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
