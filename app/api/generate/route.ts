import { requireUser } from '@/lib/auth';
import { getGenerationContext } from '@/lib/generation/context';
import { createGenerationHandler } from '@/lib/generation/handler';
import { generateQuestions, reserveGenerationAttempt } from '@/lib/generation/provider';
import { critiqueExam } from '@/lib/generation/quality';

export const POST = createGenerationHandler({
  authenticate: requireUser,
  getSettings: () => ({
    keyPresent: !!process.env.OPENROUTER_API_KEY,
    model: process.env.OPENROUTER_MODEL,
    dailyLimit: Number(process.env.DAILY_GENERATION_LIMIT || 30),
  }),
  getContext: getGenerationContext,
  reserveAttempt: reserveGenerationAttempt,
  callModel: generateQuestions,
  critique: critiqueExam,
});
