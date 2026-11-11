import { requireUser } from '@/lib/auth';
import { getPassageDraftContext } from '@/lib/generation/context';
import { createPassageDraftHandler } from '@/lib/generation/passage-draft';
import {
  generateQuestions,
  researchHigh2ExamStyle,
  reserveGenerationAttempt,
} from '@/lib/generation/provider';

export const maxDuration = 180;

export const POST = createPassageDraftHandler({
  authenticate: requireUser,
  getSettings: () => ({
    keyPresent: !!process.env.OPENROUTER_API_KEY,
    model: process.env.OPENROUTER_MODEL,
    dailyLimit: Number(process.env.DAILY_GENERATION_LIMIT || 30),
  }),
  getContext: getPassageDraftContext,
  reserveAttempt: reserveGenerationAttempt,
  research: researchHigh2ExamStyle,
  draft: generateQuestions,
});
