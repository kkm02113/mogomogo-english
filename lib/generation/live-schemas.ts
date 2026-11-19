// Transport schemas describe model-owned content only. Slot identity and review metadata
// are assigned by the pipeline, after these untrusted results arrive.
const text = { type: 'string' };
const integer = { type: 'integer' };
const array = (items: object) => ({ type: 'array', items });
const nullable = (schema: object) => ({ anyOf: [schema, { type: 'null' }] });
export const object = (properties: Record<string, object>) => ({
  type: 'object',
  properties,
  required: Object.keys(properties),
  additionalProperties: false,
});
const mark = object({
  kind: { type: 'string', enum: ['circled', 'letter', 'slot'] },
  index: integer,
  letterCase: nullable({ type: 'string', enum: ['upper', 'lower'] }),
});
const segments = array(
  object({
    text,
    style: nullable({ type: 'string', enum: ['underline', 'blank'] }),
    mark: nullable(mark),
  }),
);
const typeData = {
  anyOf: [
    object({ summary: segments }),
    object({
      chart: object({
        title: text,
        unit: text,
        rows: array(object({ label: text, value: { type: 'number' } })),
      }),
    }),
    object({
      notice: object({
        title: text,
        items: array(object({ label: text, value: text })),
      }),
    }),
  ],
};
const question = object({
  stem: text,
  segments: nullable(segments),
  given: nullable(text),
  parts: nullable(
    array(object({ label: { type: 'string', enum: ['A', 'B', 'C', 'D'] }, segments })),
  ),
  choices: array(text),
  answer: { anyOf: [text, integer] },
  explanation: text,
  evidence: array(object({ quote: text, start: nullable(integer), end: nullable(integer) })),
  glosses: nullable(array(object({ term: text, meaning: text }))),
  data: nullable(typeData),
});
export const draftSchema = {
  name: 'draft_questions',
  schema: object({ questions: array(question) }),
};
export const choiceSchema = {
  name: 'independent_choice',
  schema: object({
    kind: { const: 'choice', type: 'string' },
    chosen: nullable(integer),
    validOptions: array(integer),
  }),
};
export const bracketSchema = {
  name: 'independent_brackets',
  schema: object({ kind: { const: 'brackets', type: 'string' }, text }),
};
export const critiqueSchema = {
  name: 'semantic_critique',
  schema: object({ warnings: array(object({ reason: text, evidence: text })) }),
};
export function omitNulls(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(omitNulls);
  if (value && typeof value === 'object')
    return Object.fromEntries(
      Object.entries(value)
        .filter(([, item]) => item !== null)
        .map(([key, item]) => [key, omitNulls(item)]),
    );
  return value;
}
