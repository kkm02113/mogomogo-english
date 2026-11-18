import { join } from 'node:path';
import type { Download, Page } from '@playwright/test';

export function trackPilotDownloads(page: Page, directory: string, kind: 'pdf' | 'json') {
  const pending: Promise<Error | null>[] = [];
  const label = kind === 'pdf' ? 'exam' : 'observation';
  const save = (download: Download) => {
    const number = String(pending.length + 1).padStart(2, '0');
    pending.push(
      download.saveAs(join(directory, `${label}-${number}.${kind}`)).then(
        () => null,
        (error: unknown) => new Error(`${label}-${number} 저장 실패`, { cause: error }),
      ),
    );
  };
  page.on('download', save);
  return async () => {
    page.off('download', save);
    const errors = (await Promise.all(pending)).filter(Boolean);
    if (errors.length) throw new AggregateError(errors, '관찰 파일을 저장하지 못했습니다.');
  };
}
