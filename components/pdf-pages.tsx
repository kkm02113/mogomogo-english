'use client';

import { useEffect, useRef } from 'react';
import type { PDFDocumentProxy, RenderTask } from 'pdfjs-dist';

export function PdfPages({
  bytes,
  zoom,
  onReady,
  onError,
  firstPageOnly = false,
}: {
  bytes: Uint8Array;
  zoom: number;
  onReady: () => void;
  onError: () => void;
  firstPageOnly?: boolean;
}) {
  const container = useRef<HTMLDivElement>(null);
  const callbacks = useRef({ onReady, onError });
  useEffect(() => {
    callbacks.current = { onReady, onError };
  }, [onReady, onError]);
  useEffect(() => {
    const host = container.current;
    if (!host) return;
    let active = true;
    let document: PDFDocumentProxy | undefined;
    let loading: ReturnType<(typeof import('pdfjs-dist'))['getDocument']> | undefined;
    let pagesObserver: IntersectionObserver | undefined;
    const tasks = new Set<RenderTask>();
    let revision = 0;
    const fail = () => {
      if (active) callbacks.current.onError();
    };
    async function layout() {
      if (!document || !active) return;
      const current = ++revision;
      pagesObserver?.disconnect();
      for (const task of tasks) task.cancel();
      tasks.clear();
      host!.replaceChildren();
      const first = await document.getPage(1);
      if (!active || current !== revision) return;
      const natural = first.getViewport({ scale: 1 });
      const width = Math.max(1, host!.clientWidth - (firstPageOnly ? 0 : 24)) * zoom;
      const scale = width / natural.width;
      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      const queue = new Map<number, HTMLDivElement>();
      const painted = new Set<number>();
      let running = 0;
      const isCurrent = () => active && current === revision;
      async function paint(index: number, frame: HTMLDivElement) {
        const page = await document!.getPage(index);
        if (!isCurrent()) return;
        const viewport = page.getViewport({ scale: scale * ratio });
        const canvas = window.document.createElement('canvas');
        canvas.width = Math.ceil(viewport.width);
        canvas.height = Math.ceil(viewport.height);
        canvas.style.width = `${width}px`;
        canvas.style.height = `${(natural.height * scale).toFixed(2)}px`;
        canvas.setAttribute('role', 'img');
        canvas.setAttribute('aria-label', `PDF ${index}쪽`);
        frame.replaceChildren(canvas);
        const task = page.render({ canvas, viewport });
        tasks.add(task);
        try {
          await task.promise;
          if (isCurrent() && index === 1) callbacks.current.onReady();
        } finally {
          tasks.delete(task);
        }
      }
      function drain() {
        if (!isCurrent()) return;
        while (running < 2 && queue.size) {
          const [index, frame] = queue.entries().next().value!;
          queue.delete(index);
          painted.add(index);
          running++;
          void paint(index, frame)
            .catch(() => {
              if (isCurrent()) fail();
            })
            .finally(() => {
              running--;
              drain();
            });
        }
      }
      pagesObserver = new IntersectionObserver(
        (entries) => {
          for (const entry of entries) {
            const frame = entry.target as HTMLDivElement;
            const index = Number(frame.dataset.page);
            if (entry.isIntersecting && !painted.has(index)) queue.set(index, frame);
            else if (!entry.isIntersecting) queue.delete(index);
          }
          drain();
        },
        { root: host!.parentElement, rootMargin: '600px 0px' },
      );
      for (let index = 1; index <= (firstPageOnly ? 1 : document.numPages); index++) {
        const frame = window.document.createElement('div');
        frame.className = 'pdf-page';
        frame.dataset.page = String(index);
        frame.style.width = `${width}px`;
        frame.style.height = `${(natural.height * scale).toFixed(2)}px`;
        frame.textContent = `${index}쪽 준비 중`;
        host!.append(frame);
        pagesObserver.observe(frame);
        if (index === 1) queue.set(index, frame);
      }
      drain();
    }
    let width = host.clientWidth;
    const observer = new ResizeObserver(() => {
      if (width === host.clientWidth) return;
      width = host.clientWidth;
      void layout().catch(fail);
    });
    observer.observe(host);
    void import('pdfjs-dist')
      .then(async (pdfjs) => {
        if (!active) return;
        pdfjs.GlobalWorkerOptions.workerSrc = new URL(
          'pdfjs-dist/build/pdf.worker.min.mjs',
          import.meta.url,
        ).toString();
        // PDF.js transfers its input to the worker; retain original download bytes.
        loading = pdfjs.getDocument({ data: bytes.slice() });
        document = await loading.promise;
        if (active) await layout();
      })
      .catch(fail);
    return () => {
      active = false;
      revision++;
      observer.disconnect();
      pagesObserver?.disconnect();
      for (const task of tasks) task.cancel();
      host.replaceChildren();
      void loading?.destroy();
    };
  }, [bytes, firstPageOnly, zoom]);
  return <div ref={container} className="pdf-pages" aria-label="PDF 페이지" />;
}
