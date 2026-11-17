'use client';
import { useState } from 'react';
import Link from 'next/link';
import { toast } from 'sonner';
import type { ReferenceParagraph } from '@/lib/references/types';
import { discardReferenceFile, uploadReferenceFile } from '@/lib/references/client-upload';

const accepted = '.pdf,.docx,.txt,.hwpx,.jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp';

export function PassageUpload({
  signedIn,
  getAccountEpoch,
  getPassageEpoch = getAccountEpoch,
  onPassage,
  onClear,
  onOpenLibrary,
  onLogin,
}: {
  signedIn: boolean;
  getAccountEpoch: () => number;
  getPassageEpoch?: () => number;
  onPassage: (text: string, filename: string, epoch: number) => void;
  onClear: () => void;
  onOpenLibrary: () => void;
  onLogin?: () => void;
}) {
  const [file, setFile] = useState<File | null>(null);
  const [rights, setRights] = useState(false);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('');
  const [paragraphs, setParagraphs] = useState<ReferenceParagraph[]>([]);
  const [selected, setSelected] = useState<number[]>([]);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [extractionEpoch, setExtractionEpoch] = useState<number | null>(null);

  async function extract() {
    if (!signedIn || !file || !rights) {
      setStatus('자료의 보관·AI 전송 권한을 확인해 주세요.');
      return;
    }
    const epoch = getAccountEpoch();
    setBusy(true);
    setParagraphs([]);
    setSelected([]);
    setWarnings([]);
    setExtractionEpoch(null);
    try {
      const result = await uploadReferenceFile(file, (message) => {
        if (epoch === getPassageEpoch()) setStatus(message);
      });
      if (epoch !== getAccountEpoch()) return;
      if (epoch === getPassageEpoch()) {
        setParagraphs(result.paragraphs);
        setWarnings(result.warnings);
        setSelected(result.paragraphs.length === 1 ? [0] : []);
        setExtractionEpoch(epoch);
      }
      try {
        await discardReferenceFile(result.id);
        if (epoch === getPassageEpoch())
          setStatus('추출했습니다. 사용할 지문 문단을 선택해 주세요.');
      } catch {
        if (epoch !== getAccountEpoch()) return;
        const warning = '임시 원본을 자동 삭제하지 못했습니다. 교사 자료함에서 삭제해 주세요.';
        if (epoch === getPassageEpoch()) setStatus(`추출했습니다. ${warning}`);
        else toast.warning(warning);
      }
    } catch (error) {
      if (epoch === getPassageEpoch()) setStatus((error as Error).message);
    } finally {
      if (epoch === getPassageEpoch()) setBusy(false);
    }
  }

  function choose() {
    if (!signedIn || extractionEpoch === null || extractionEpoch !== getPassageEpoch()) return;
    const text = [...selected]
      .sort((a, b) => a - b)
      .map((index) => paragraphs[index]?.text || '')
      .join('\n\n')
      .trim();
    if (text.length > 12000) {
      setStatus('선택한 지문이 12,000자를 넘습니다. 문단을 줄여 주세요.');
      return;
    }
    if (text.split(/\s+/).filter(Boolean).length < 50) {
      setStatus('50단어 이상인 지문을 선택해 주세요.');
      return;
    }
    onPassage(text, file?.name || '업로드 자료', extractionEpoch);
    setStatus('지문을 적용했습니다. 아래에서 OCR 결과를 확인하고 문제를 만드세요.');
  }

  return (
    <div className="passage-upload">
      <p>
        PDF · DOCX · TXT · HWPX는 20MB, JPG · PNG · WebP 사진은 8MB까지 가능합니다. 스캔 PDF는
        10쪽까지 OCR로 읽으며 일일 AI 사용량에 포함됩니다.
      </p>
      <div className="passage-upload-actions">
        <label className="passage-file-label">
          파일 선택
          <input
            type="file"
            accept={accepted}
            disabled={busy || !signedIn}
            onChange={(event) => {
              setFile(event.target.files?.[0] || null);
              setParagraphs([]);
              setSelected([]);
              setStatus('');
              onClear();
            }}
            aria-label="지문 또는 시험 파일 선택"
          />
        </label>
        <label className="passage-file-label">
          사진 찍기
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            capture="environment"
            disabled={busy || !signedIn}
            onChange={(event) => {
              setFile(event.target.files?.[0] || null);
              setParagraphs([]);
              setSelected([]);
              setStatus('');
              onClear();
            }}
            aria-label="지문 사진 찍기"
          />
        </label>
      </div>
      {file && (
        <p className="passage-filename">
          선택: {file.name} · {(file.size / 1024 / 1024).toFixed(1)}MB
        </p>
      )}
      <label className="reference-rights">
        <input
          type="checkbox"
          checked={rights}
          onChange={(event) => setRights(event.target.checked)}
        />
        <span>자료의 보관과 AI 전송 권한이 있으며 학생 개인정보를 제거했습니다.</span>
      </label>
      {signedIn ? (
        <button
          type="button"
          className="reference-primary"
          disabled={!file || !rights || busy}
          onClick={extract}
        >
          {busy ? '추출 중…' : '파일에서 지문 추출'}
        </button>
      ) : (
        <p>
          파일을 올리려면{' '}
          <Link
            href="/login"
            onNavigate={(event) => {
              if (!onLogin) return;
              event.preventDefault();
              onLogin();
            }}
          >
            로그인
          </Link>
          해 주세요.
        </p>
      )}
      {status && (
        <p role="status" className="reference-status">
          {status}
        </p>
      )}
      {warnings.map((warning, index) => (
        <p key={index} className="reference-warning">
          {warning}
        </p>
      ))}
      {!!paragraphs.length && (
        <div className="passage-selection">
          <strong>문제의 근거로 사용할 문단 선택</strong>
          <p>시험 파일에 여러 지문이나 정답표가 있다면 한 지문에 해당하는 문단만 고르세요.</p>
          <div className="passage-selection-list">
            {paragraphs.map((paragraph, index) => (
              <label key={paragraph.ordinal}>
                <input
                  type="checkbox"
                  checked={selected.includes(index)}
                  onChange={(event) =>
                    setSelected((previous) =>
                      event.target.checked
                        ? [...previous, index]
                        : previous.filter((item) => item !== index),
                    )
                  }
                />
                <span>
                  <b>
                    {paragraph.page ? `${paragraph.page}쪽 · ` : ''}문단 {index + 1}
                  </b>
                  <small>
                    {paragraph.text.slice(0, 220)}
                    {paragraph.text.length > 220 ? '…' : ''}
                  </small>
                </span>
              </label>
            ))}
          </div>
          <button
            className="reference-primary"
            type="button"
            disabled={!selected.length}
            onClick={choose}
          >
            선택한 문단을 지문으로 사용
          </button>
        </div>
      )}
      <button className="passage-library-link" type="button" onClick={onOpenLibrary}>
        시험 관련 자료를 AI 문항 형식 참고용으로 보관하려면 교사 자료함 열기 →
      </button>
    </div>
  );
}
