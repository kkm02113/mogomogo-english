import { z } from 'zod';
import { idSchema } from '../domain/annotations.ts';
import { examSettingsSchema, passageSchema } from '../domain/exam-v2.ts';
import { difficultyLevelSchema } from '../domain/metadata.ts';
import { legacyTypes } from '../question-types/common.ts';
import { registry } from '../question-types/index.ts';
import type { GenerationRequest, GenerationUnit } from '../contracts/generation.ts';

const slotSchema = z
  .object({
    id: idSchema,
    typeId: z.string(),
    legacyType: z.enum(legacyTypes).optional(),
    passageId: idSchema,
    number: z.number().int().min(1).max(999),
    points: z.union([z.literal(2), z.literal(3)]),
    groupId: idSchema.optional(),
    groupInstruction: z.string().min(1).max(16000).optional(),
  })
  .strict();
export const generationRequestSchema = z
  .object({
    requestId: z.string().uuid(),
    title: z
      .string()
      .min(1)
      .max(100)
      .refine((value) => !!value.trim()),
    difficulty: difficultyLevelSchema,
    settings: examSettingsSchema,
    passages: z.array(passageSchema).max(61),
    slots: z.array(slotSchema).min(1).max(60),
  })
  .strict();

export function buildGenerationUnits(request: GenerationRequest): GenerationUnit[] {
  const parsed = generationRequestSchema.parse(request);
  const passageIds = new Set(parsed.passages.map((p) => p.id));
  if (passageIds.size !== parsed.passages.length) throw new Error('DUPLICATE_PASSAGE');
  const ids = new Set<string>();
  const numbers = new Set<number>();
  const groups = new Map<string, GenerationUnit>();
  const units: GenerationUnit[] = [];
  for (const slot of parsed.slots) {
    if (!Object.hasOwn(registry, slot.typeId) && slot.typeId !== 'legacy')
      throw new Error('UNSUPPORTED_TYPE');
    if ((slot.typeId === 'legacy') !== !!slot.legacyType) throw new Error('INVALID_LEGACY_TYPE');
    if (!passageIds.has(slot.passageId)) throw new Error('MISSING_PASSAGE');
    if (ids.has(slot.id) || numbers.has(slot.number)) throw new Error('DUPLICATE_SLOT');
    if (
      !!slot.groupId !== !!slot.groupInstruction ||
      (slot.groupInstruction && !slot.groupInstruction.trim())
    )
      throw new Error('INVALID_GROUP');
    ids.add(slot.id);
    numbers.add(slot.number);
    const typed = slot as GenerationRequest['slots'][number];
    if (!slot.groupId) {
      units.push({ id: `slot:${slot.id}`, slots: [typed] });
      continue;
    }
    const group = groups.get(slot.groupId);
    if (group) {
      if (
        group.slots[0].passageId !== slot.passageId ||
        group.slots[0].groupInstruction !== slot.groupInstruction
      )
        throw new Error('INVALID_GROUP');
      group.slots.push(typed);
    } else {
      const unit = { id: `group:${slot.groupId}`, slots: [typed] };
      groups.set(slot.groupId, unit);
      units.push(unit);
    }
  }
  return units;
}
