'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { PrintOptionsValue } from '@/components/print-options';
import { canExport, toExamV2, type Exam } from '@/lib/exam';
import { requestExamPdf } from '@/lib/render/client';
import type { RenderVariant } from '@/lib/render/types';
type Result = {
  key: string;
  epoch: number;
  bytes?: Uint8Array<ArrayBuffer>;
  ready?: boolean;
  error?: string;
};
export function usePrintPdf(
  exam: Exam,
  options: PrintOptionsValue,
  variant: RenderVariant,
  getAccountEpoch: () => number,
  valid: boolean,
) {
  const canonical = useMemo(() => toExamV2(exam), [exam]);
  const [retry, setRetry] = useState(0);
  const [zoom, setZoom] = useState(1);
  const [result, setResult] = useState<Result | null>(null);
  const lifecycle = useRef<{ controller?: AbortController; active: boolean }>({ active: true });
  const epochReader = useRef(getAccountEpoch);
  const urls = useRef(new Set<string>());
  const key = JSON.stringify([canonical, options, variant, retry, getAccountEpoch()]);
  const currentKey = useRef(key);
  useEffect(() => {
    epochReader.current = getAccountEpoch;
    currentKey.current = key;
  }, [getAccountEpoch, key]);
  const current = result?.key === key && result.epoch === getAccountEpoch() ? result : null;
  useEffect(() => {
    if (!valid) return;
    const controller = new AbortController();
    lifecycle.current = { active: true, controller };
    let active = true;
    const epoch = epochReader.current();
    const isCurrent = () =>
      active &&
      lifecycle.current.active &&
      currentKey.current === key &&
      epoch === epochReader.current();
    const timer = window.setTimeout(() => {
      if (controller.signal.aborted || !isCurrent()) return;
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
            setResult({
              key,
              epoch,
              error: 'PDF를 만들지 못했습니다. 잠시 후 다시 시도해 주세요.',
            });
        });
    }, 180);
    return () => {
      active = false;
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [canonical, options, variant, retry, key, valid]);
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
      !valid ||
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
  return {
    key,
    current: valid ? current : null,
    zoom,
    download,
    updateReady,
    invalidate,
    setZoom(value: number) {
      setZoom(value);
      setResult((previous) => (previous ? { ...previous, ready: false } : previous));
    },
    retry() {
      invalidate();
      setRetry((value) => value + 1);
    },
  };
}
