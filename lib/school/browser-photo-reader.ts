import { readOcrBoxes, type Recognition } from './photo-ocr';

export type BrowserPhotoReader = {
  recognize: (canvas: HTMLCanvasElement) => Promise<Recognition>;
  close: () => Promise<void>;
};

function awaitPhotoWorker<T>(pending: Promise<T>, signal: AbortSignal, timeout: number) {
  return new Promise<T>((resolve, reject) => {
    const stop = () => {
      clearTimeout(timer);
      signal.removeEventListener('abort', abort);
    };
    const abort = () => {
      stop();
      reject(signal.reason);
    };
    const timer = setTimeout(() => {
      stop();
      reject(new Error('사진 인식 시간이 초과되었습니다.'));
    }, timeout);
    pending.then(resolve, reject).finally(stop);
    if (signal.aborted) abort();
    else signal.addEventListener('abort', abort, { once: true });
  });
}

export async function openBrowserPhotoReader(signal: AbortSignal): Promise<BrowserPhotoReader> {
  const { createWorker, OEM, PSM } = await import('tesseract.js');
  signal.throwIfAborted();
  const assets = new URL('/school-ocr/', window.location.origin).href;
  const ready = createWorker(['eng', 'kor'], OEM.LSTM_ONLY, {
    workerPath: assets + 'worker.min.js',
    corePath: assets + 'tesseract-core-lstm.wasm.js',
    langPath: assets.slice(0, -1),
    workerBlobURL: false,
    errorHandler: () => {},
  });
  const worker = await awaitPhotoWorker(ready, signal, 60_000).catch(() => {
    void ready.then(
      (late) => late.terminate(),
      () => {},
    );
    signal.throwIfAborted();
    throw new Error(
      '사진 인식 파일을 불러오지 못했습니다. 연결 상태를 확인하고 다시 시도해 주세요.',
    );
  });
  try {
    await awaitPhotoWorker(
      worker.setParameters({ tessedit_pageseg_mode: PSM.AUTO }),
      signal,
      10_000,
    );
  } catch {
    await worker.terminate();
    signal.throwIfAborted();
    throw new Error('사진 인식을 초기화하지 못했습니다. 다시 시도해 주세요.');
  }

  return {
    async recognize(canvas) {
      const { data } = await awaitPhotoWorker(
        worker.recognize(canvas, {}, { blocks: true }),
        signal,
        40_000,
      );
      const boxes = (data.blocks ?? []).flatMap(({ paragraphs }) =>
        paragraphs.flatMap(({ lines }) =>
          lines.map(({ bbox, text }) => ({
            rawValue: text,
            boundingBox: {
              x: bbox.x0,
              y: bbox.y0,
              width: bbox.x1 - bbox.x0,
              height: bbox.y1 - bbox.y0,
            },
          })),
        ),
      );
      return { text: boxes.length ? readOcrBoxes(boxes) : data.text, confidence: data.confidence };
    },
    async close() {
      await worker.terminate();
    },
  };
}
