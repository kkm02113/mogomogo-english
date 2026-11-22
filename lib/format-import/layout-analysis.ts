import { createCanvas } from '@napi-rs/canvas';
import { ApiError, checkOrigin, failure, jsonResponse, readBody } from '../http.ts';
import { importTextPdfLayout, TextLayoutImportError } from './import-layout.ts';
import { importScanLayout } from './import-scan-layout.ts';
import { isScanPdf, readScanRasters, ScanLayoutError, type ScanPaper } from './scan-raster.ts';
import {
  analyzeLayoutSchema,
  layoutUploadBodyBytes,
  layoutUploadBytes,
  type LayoutAnalysis,
} from './layout-workspace.ts';

async function firstPagePreview(bytes: Uint8Array, paper: ScanPaper) {
  for await (const { canvas } of readScanRasters(bytes, paper)) {
    const scale = Math.min(1, 900 / canvas.width, 1300 / canvas.height);
    const preview = createCanvas(Math.ceil(canvas.width * scale), Math.ceil(canvas.height * scale));
    preview.getContext('2d').drawImage(canvas, 0, 0, preview.width, preview.height);
    return 'data:image/jpeg;base64,' + preview.toBuffer('image/jpeg', 80).toString('base64');
  }
  throw new ApiError('원본 첫 쪽의 미리보기를 만들지 못했습니다.');
}

let activeAnalyses = 0;
export function createLayoutAnalysisHandler(authenticate: () => Promise<unknown>) {
  return async function POST(request: Request) {
    try {
      checkOrigin(request);
      await authenticate();
      const { file, paper } = analyzeLayoutSchema.parse(
        await readBody(request, layoutUploadBodyBytes),
      );
      return jsonResponse(await analyzeLayout(Buffer.from(file, 'base64'), paper));
    } catch (error) {
      return failure(error);
    }
  };
}

export async function analyzeLayout(bytes: Uint8Array, paper?: ScanPaper): Promise<LayoutAnalysis> {
  if (!bytes.length || bytes.length > layoutUploadBytes)
    throw new ApiError('3MB 이하의 PDF 또는 사진을 선택해 주세요.', 413);
  if (activeAnalyses >= 2)
    throw new ApiError('다른 양식을 분석하는 중입니다. 잠시 후 다시 시도해 주세요.', 429);
  activeAnalyses++;
  try {
    if (isScanPdf(bytes)) {
      try {
        const { profile, reviewFields, notices } = await importTextPdfLayout(bytes);
        return {
          profile,
          reviewFields,
          notices,
          originalPreview: await firstPagePreview(bytes, 'A4'),
          measured: {},
        };
      } catch (error) {
        if (
          !(error instanceof TextLayoutImportError) ||
          !['NO_TEXT_LAYER', 'MIXED_TEXT_LAYER'].includes(error.code)
        )
          throw error;
      }
    }
    const { profile, reviewFields, notices, measurements } = await importScanLayout(bytes, {
      paper,
    });
    return {
      profile,
      reviewFields,
      notices,
      originalPreview: await firstPagePreview(bytes, paper ?? 'A4'),
      measured: {
        'page.margin.top': measurements.marginMm.top,
        'page.margin.bottom': measurements.marginMm.bottom,
        'page.margin.left': measurements.marginMm.left,
        'page.margin.right': measurements.marginMm.right,
        'columns.count': measurements.columns,
        'columns.gapMm': measurements.gapMm,
        'columns.divider.show': measurements.divider,
        'header.rule': measurements.headerRule,
      },
    };
  } catch (error) {
    if (error instanceof ScanLayoutError || error instanceof TextLayoutImportError) {
      if (['PDF_PAGE_LIMIT', 'SCAN_PAGE_LIMIT'].includes(error.code))
        throw new ApiError('20쪽 이하의 PDF를 선택해 주세요.');
      throw new ApiError(
        '양식을 측정하지 못했습니다. 용지 전체가 보이는 세로 PDF나 사진으로 다시 시도해 주세요.',
      );
    }
    throw error;
  } finally {
    activeAnalyses--;
  }
}
