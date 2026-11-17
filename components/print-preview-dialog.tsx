'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { Download, LoaderCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { PdfPages } from '@/components/pdf-pages';
import { PrintOptions, type PrintOptionsValue } from '@/components/print-options';
import { canExport, toExamV2, type Exam } from '@/lib/exam';
import { defaultLayoutProfile } from '@/lib/render/defaults';
import { requestExamPdf } from '@/lib/render/client';
import type { RenderVariant } from '@/lib/render/types';

type Result = {
  key: string;
  epoch: number;
  bytes?: Uint8Array<ArrayBuffer>;
  ready?: boolean;
  error?: string;
};
export function PrintPreviewDialog({
  exam,
  onOpenChange,
  getAccountEpoch,
}: {
  exam: Exam;
  onOpenChange: (open: boolean) => void;
  getAccountEpoch: () => number;
}) {
  const canonical = useMemo(() => toExamV2(exam), [exam]);
  const [options, setOptions] = useState<PrintOptionsValue>(() => ({
    settings: canonical.settings,
    profile: defaultLayoutProfile(canonical.settings),
  }));
  const [variant, setVariant] = useState<RenderVariant>('student');
  const [retry, setRetry] = useState(0);
  const [zoom, setZoom] = useState(1);
  const [result, setResult] = useState<Result | null>(null);
  const lifecycle = useRef<{ controller?: AbortController; active: boolean }>({ active: true });
  const epochReader = useRef(getAccountEpoch);
  const urls = useRef(new Set<string>());
  const key = JSON.stringify([canonical, options, variant, retry]);
  const currentKey = useRef(key);
  useEffect(() => {
    epochReader.current = getAccountEpoch;
    currentKey.current = key;
  }, [getAccountEpoch, key]);
  const current = result?.key === key && result.epoch === getAccountEpoch() ? result : null;
  useEffect(() => {
    const controller = new AbortController();
    lifecycle.current = { active: true, controller };
    let active = true;
    const epoch = epochReader.current();
    const isCurrent = () =>
      active &&
      lifecycle.current.active &&
      currentKey.current === key &&
      epoch === epochReader.current();
    void requestExamPdf(
      { ...canonical, settings: options.settings },
      variant,
      options.profile,
      controller.signal,
    )
      .then((bytes) => {
        if (isCurrent()) setResult({ key, epoch, bytes });
      })
      .catch(() => {
        if (isCurrent() && !controller.signal.aborted)
          setResult({ key, epoch, error: 'PDF를 만들지 못했습니다. 잠시 후 다시 시도해 주세요.' });
      });
    return () => {
      active = false;
      controller.abort();
    };
  }, [canonical, options, variant, retry, key]);
  useEffect(() => {
    const pending = urls.current;
    return () => {
      lifecycle.current.active = false;
      lifecycle.current.controller?.abort();
      for (const url of pending) URL.revokeObjectURL(url);
      pending.clear();
    };
  }, []);
  function invalidate() {
    lifecycle.current.active = false;
    lifecycle.current.controller?.abort();
    setResult(null);
  }
  function close() {
    lifecycle.current.active = false;
    lifecycle.current.controller?.abort();
    setResult(null);
    onOpenChange(false);
  }
  function updateReady(ready: boolean) {
    if (
      !lifecycle.current.active ||
      currentKey.current !== key ||
      current?.epoch !== epochReader.current()
    )
      return;
    setResult((previous) =>
      previous?.key === key
        ? {
            ...previous,
            ready,
            error: ready ? undefined : 'PDF 페이지를 표시하지 못했습니다. 다시 시도해 주세요.',
          }
        : previous,
    );
  }
  function download() {
    if (
      !current?.ready ||
      !current.bytes ||
      !canExport(exam) ||
      !lifecycle.current.active ||
      current.epoch !== epochReader.current()
    )
      return;
    const url = URL.createObjectURL(new Blob([current.bytes], { type: 'application/pdf' }));
    urls.current.add(url);
    const anchor = document.createElement('a');
    anchor.href = url;
    const label =
      variant === 'student' ? '학생용' : variant === 'answer-key' ? '빠른정답표' : '정답해설';
    anchor.download = `${exam.title.replace(/[\\/:*?"<>|]/g, '_')}_${label}.pdf`;
    anchor.click();
    setTimeout(() => {
      URL.revokeObjectURL(url);
      urls.current.delete(url);
    }, 0);
  }
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) close();
      }}
    >
      <DialogContent className="preview-dialog" showCloseButton={false}>
        <DialogHeader>
          <DialogTitle>출력 미리보기</DialogTitle>
          <DialogDescription>화면에 표시한 PDF를 그대로 다운로드합니다.</DialogDescription>
        </DialogHeader>
        <Button
          className="preview-close"
          variant="outline"
          onClick={close}
          aria-label="미리보기 닫기"
        >
          닫기
        </Button>
        <div className="preview-controls">
          <Tabs
            value={variant}
            onValueChange={(value) => {
              invalidate();
              setVariant(value as RenderVariant);
            }}
          >
            <TabsList>
              <TabsTrigger value="student">학생용 시험지</TabsTrigger>
              <TabsTrigger value="answer-key">빠른 정답표</TabsTrigger>
              <TabsTrigger value="teacher">정답·해설</TabsTrigger>
            </TabsList>
          </Tabs>
          <Button data-primary onClick={download} disabled={!current?.ready || !canExport(exam)}>
            <Download size={18} /> PDF 다운로드
          </Button>
        </div>
        <PrintOptions
          value={options}
          onChange={(value) => {
            invalidate();
            setOptions(value);
          }}
        />
        <label className="preview-zoom">
          화면 배율
          <select
            value={zoom}
            onChange={(event) => {
              setZoom(Number(event.target.value));
              setResult((previous) => (previous ? { ...previous, ready: false } : previous));
            }}
          >
            <option value={1}>페이지 너비에 맞춤</option>
            <option value={1.5}>150%</option>
            <option value={2}>200%</option>
          </select>
        </label>
        {current?.error ? (
          <div role="alert" className="preview-status">
            <p>{current.error}</p>
            <Button
              onClick={() => {
                invalidate();
                setRetry((value) => value + 1);
              }}
            >
              다시 시도
            </Button>
          </div>
        ) : (
          <>
            {!current?.ready && (
              <p role="status" className="preview-status">
                <LoaderCircle className="spin" size={18} /> PDF 미리보기를 준비하고 있습니다.
              </p>
            )}
            <div className="pdf-scroll" aria-busy={!current?.ready}>
              {current?.bytes && (
                <PdfPages
                  key={key}
                  bytes={current.bytes}
                  zoom={zoom}
                  onReady={() => updateReady(true)}
                  onError={() => updateReady(false)}
                />
              )}
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
