import { unzipSync } from 'fflate';
import { ApiError } from '../http.ts';
import type { ReferenceFormat } from './store';

const MAX_UNPACKED_BYTES = 60 * 1024 * 1024;
const decoder = new TextDecoder('utf-8', { fatal: true });

export function boundedZip(bytes: Uint8Array): Record<string, Uint8Array> {
  let total = 0;
  let files = 0;
  try {
    return unzipSync(bytes, { filter: file => {
      total += file.originalSize;
      files++;
      if (total > MAX_UNPACKED_BYTES || files > 2000) throw new ApiError('압축 해제 용량이 60MB를 넘습니다.');
      return file.name === 'mimetype' || file.name === 'Contents/content.hpf' || /^Contents\/section\d+\.xml$/.test(file.name) || file.name === 'word/document.xml';
    } });
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw new ApiError('압축 파일이 손상되었거나 지원되지 않습니다.');
  }
}

export function decodeUtf8(bytes: Uint8Array): string {
  try { return decoder.decode(bytes); }
  catch { throw new ApiError('UTF-8 텍스트 파일만 지원합니다.'); }
}

export function detectReferenceFormat(bytes: Uint8Array, filename: string): ReferenceFormat {
  const extension = filename.split('.').at(-1)?.toLowerCase();
  if (!['pdf', 'docx', 'txt', 'hwpx'].includes(extension || '')) throw new ApiError('PDF, DOCX, TXT, HWPX 파일만 지원합니다.');
  if (bytes.length < 4) throw new ApiError('파일이 비어 있거나 손상되었습니다.');
  const header = new TextDecoder().decode(bytes.subarray(0, 5));
  if (extension === 'pdf') {
    if (!header.startsWith('%PDF-')) throw new ApiError('PDF 파일 형식이 일치하지 않습니다.');
    return 'pdf';
  }
  if (extension === 'txt') {
    if (header.startsWith('PK') || header.startsWith('%PDF-') || bytes.includes(0)) throw new ApiError('TXT 파일 형식이 일치하지 않습니다.');
    decodeUtf8(bytes);
    return 'txt';
  }
  if (!header.startsWith('PK')) throw new ApiError('압축 문서 형식이 일치하지 않습니다.');
  const entries = boundedZip(bytes);
  if (extension === 'docx' && entries['word/document.xml']) return 'docx';
  if (extension === 'hwpx' && entries.mimetype && entries['Contents/content.hpf'] && Object.keys(entries).some(name => /^Contents\/section\d+\.xml$/.test(name)) && decodeUtf8(entries.mimetype).trim() === 'application/hwp+zip') return 'hwpx';
  throw new ApiError('파일의 실제 형식과 확장자가 일치하지 않습니다.');
}
