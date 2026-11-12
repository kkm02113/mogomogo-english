import { examV2Schema, defaultExamSettings, type ExamV2, type PassageV2 } from './exam-v2.ts';
import { legacyExamSchema } from './exam-v1-schema.ts';
import { parseLegacySegments } from './legacy-segments.ts';
import { examViewSchema, mergeExamView } from './exam-view.ts';

/** Read conversion is deterministic; only canonical v2 is returned for persistence. */
export function toExamV2(input: unknown): ExamV2 {
  if (input && typeof input === 'object' && 'schemaVersion' in input)
    return examV2Schema.parse(input);
  if (input && typeof input === 'object' && 'sourceV2' in input)
    return mergeExamView(examViewSchema.parse(input));
  const legacy = legacyExamSchema.parse(input);
  const passages: PassageV2[] = [];
  const sourcePassageId = legacy.passage ? `legacy-source:${legacy.id}` : null;
  if (sourcePassageId)
    passages.push({ id: sourcePassageId, segments: parseLegacySegments(legacy.passage) });
  const questions = legacy.questions.map((question) => {
    const passageId = `legacy-question:${question.id}`;
    passages.push({ id: passageId, segments: parseLegacySegments(question.passage) });
    const { type, prompt, passage: unusedPassage, evidence, ...rest } = question;
    void unusedPassage;
    return {
      ...rest,
      typeId: 'legacy' as const,
      legacyType: type,
      points: question.points ?? 2,
      stem: prompt,
      passageId,
      evidence: [{ quote: evidence }],
    };
  });
  const { passage: unusedPassage, questions: unusedQuestions, ...rest } = legacy;
  void unusedPassage;
  void unusedQuestions;
  return examV2Schema.parse({
    ...rest,
    schemaVersion: 2,
    settings: { ...defaultExamSettings, startNumber: 1 },
    passages,
    groups: [],
    questions,
    compatibility: { sourcePassageId },
  });
}
