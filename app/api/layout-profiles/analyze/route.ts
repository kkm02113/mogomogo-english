import { createLayoutAnalysisHandler } from '@/lib/format-import/layout-analysis';
import { requireAppSession } from '@/lib/preview/session';

export const runtime = 'nodejs';
export const POST = createLayoutAnalysisHandler(requireAppSession);
