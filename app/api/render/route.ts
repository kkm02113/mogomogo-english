import { requireUser } from '@/lib/auth';
import { ownedLayout } from '@/lib/format-import/layout-store';
import { createRenderHandler } from '@/lib/render/handler';
import { renderExamPdf } from '@/lib/render/server';
import { mockPreviewEnabled, requirePreviewSession } from '@/lib/preview/session';

export const runtime = 'nodejs';
const render = createRenderHandler({
  authenticate: requireUser,
  loadLayout: async (id) => (await ownedLayout(id)).profile,
  render: renderExamPdf,
});
const renderPreview = createRenderHandler({
  authenticate: requirePreviewSession,
  render: renderExamPdf,
});

export function POST(request: Request) {
  return mockPreviewEnabled() ? renderPreview(request) : render(request);
}
