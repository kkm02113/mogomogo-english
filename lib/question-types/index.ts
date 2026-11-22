import { z } from 'zod';
import { legacyQuestionSchema } from './legacy.ts';
import { definition as purpose } from './purpose.ts';
import { definition as mood_change } from './mood_change.ts';
import { definition as claim } from './claim.ts';
import { definition as implied_meaning } from './implied_meaning.ts';
import { definition as gist } from './gist.ts';
import { definition as topic } from './topic.ts';
import { definition as title } from './title.ts';
import { definition as chart } from './chart.ts';
import { match as notice_match, mismatch as notice_mismatch } from './notice.ts';
import { definition as content_mismatch } from './content_mismatch.ts';
import { definition as grammar } from './grammar.ts';
import { definition as vocab_context } from './vocab_context.ts';
import { definition as blank } from './blank.ts';
import { definition as irrelevant } from './irrelevant.ts';
import { definition as order } from './order.ts';
import { definition as insertion } from './insertion.ts';
import { definition as summary } from './summary.ts';
import { definition as long_title } from './long_title.ts';
import { definition as long_vocab } from './long_vocab.ts';
import { definition as long_order } from './long_order.ts';
import { definition as reference } from './reference.ts';
import { definition as long_content_mismatch } from './long_content_mismatch.ts';

export const registry = {
  purpose,
  mood_change,
  claim,
  implied_meaning,
  gist,
  topic,
  title,
  chart,
  content_mismatch,
  notice_mismatch,
  notice_match,
  grammar,
  vocab_context,
  blank,
  irrelevant,
  order,
  insertion,
  summary,
  long_title,
  long_vocab,
  long_order,
  reference,
  long_content_mismatch,
} as const;
export type TypeId = keyof typeof registry;
export const questionSchema = z.union([
  purpose.schema,
  mood_change.schema,
  claim.schema,
  implied_meaning.schema,
  gist.schema,
  topic.schema,
  title.schema,
  chart.schema,
  content_mismatch.schema,
  notice_mismatch.schema,
  notice_match.schema,
  grammar.schema,
  vocab_context.schema,
  blank.schema,
  irrelevant.schema,
  order.schema,
  insertion.schema,
  summary.schema,
  long_title.schema,
  long_vocab.schema,
  long_order.schema,
  reference.schema,
  long_content_mismatch.schema,
  legacyQuestionSchema,
]);
export type QuestionV2 = z.infer<typeof questionSchema>;
