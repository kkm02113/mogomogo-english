import { requireUser } from '@/lib/auth';
import { ownedLayout } from '@/lib/format-import/layout-store';
import { createRenderHandler } from '@/lib/render/handler';
import { renderExamPdf } from '@/lib/render/server';

export const runtime = 'nodejs';
export const POST = createRenderHandler({
  authenticate: requireUser,
  loadLayout: async (id) => (await ownedLayout(id)).profile,
  render: renderExamPdf,
});
