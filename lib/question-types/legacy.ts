import { z } from 'zod';
import { schoolAssessmentSchema } from '../domain/assessment.ts';
import { questionBase, legacyTypes, choiceSchema, withRules, issue } from './common.ts';

export const legacyQuestionSchema = questionBase
  .extend({
    typeId: z.literal('legacy'),
    legacyType: z.enum(legacyTypes),
    choices: z.array(choiceSchema).max(5),
    answer: z.string().min(1).max(16000),
    assessment: schoolAssessmentSchema.optional(),
  })
  .superRefine((question, ctx) => {
    withRules()(question, ctx);
    if (question.assessment) {
      const points = question.assessment.rubric.reduce((total, item) => total + item.points, 0);
      if (question.legacyType !== 'writing' || points !== question.points)
        issue(ctx, 'INVALID_SCHOOL_ASSESSMENT');
    }
    if (question.legacyType === 'bracket' || question.legacyType === 'writing') {
      if (question.choices.length) issue(ctx, 'LEGACY_FREE_RESPONSE_HAS_CHOICES');
    } else if (question.choices.length !== 5 || !/^[1-5]$/.test(question.answer))
      issue(ctx, 'INVALID_LEGACY_CHOICES');
  });
