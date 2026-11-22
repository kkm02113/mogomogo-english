import { requireUser } from '@/lib/auth';
import { getGenerationContext } from '@/lib/generation/context';
import { createGenerationHandler } from '@/lib/generation/handler';
import { reserveGenerationAttempt } from '@/lib/generation/provider';
import { mockPreviewEnabled, requirePreviewSession } from '@/lib/preview/session';

const generate = createGenerationHandler({
  authenticate: requireUser,
  getSettings: () => ({
    keyPresent: !!process.env.OPENROUTER_API_KEY,
    model: process.env.OPENROUTER_MODEL,
    dailyLimit: Number(process.env.DAILY_GENERATION_LIMIT || 30),
  }),
  getContext: getGenerationContext,
  reserveAttempt: reserveGenerationAttempt,
});

const previewGenerate = createGenerationHandler({
  async authenticate() {
    await requirePreviewSession();
    return { client: undefined, userId: 'mock-preview' };
  },
  getSettings: () => ({ dailyLimit: 0 }),
  getContext: async () => [],
  reserveAttempt: async () => {},
});

export function POST(request: Request) {
  return mockPreviewEnabled() ? previewGenerate(request) : generate(request);
}
