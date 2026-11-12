import { requireUser } from '@/lib/auth';
import { createRenderHandler } from '@/lib/render/handler';
import { renderExamPdf } from '@/lib/render/server';

export const runtime = 'nodejs';
export const POST = createRenderHandler({ authenticate: requireUser, render: renderExamPdf });
