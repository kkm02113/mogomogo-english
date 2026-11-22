import { requireUser } from '@/lib/auth';
import { createLayoutAnalysisHandler } from '@/lib/format-import/layout-analysis';

export const runtime = 'nodejs';
export const POST = createLayoutAnalysisHandler(requireUser);
