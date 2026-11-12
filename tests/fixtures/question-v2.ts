export const nativeTypeIds = [
  'purpose',
  'mood_change',
  'claim',
  'implied_meaning',
  'gist',
  'topic',
  'title',
  'content_mismatch',
  'grammar',
  'vocab_context',
  'blank',
  'irrelevant',
  'order',
  'insertion',
  'summary',
  'long_title',
  'long_vocab',
  'long_order',
  'reference',
  'long_content_mismatch',
] as const;
export type FixtureType = (typeof nativeTypeIds)[number];

export function questionFixture(typeId: FixtureType = 'topic', variant = 0) {
  const words = variant
    ? ['build', 'compare', 'create', 'plan', 'listen']
    : ['share', 'learn', 'help', 'grow', 'care'];
  const body = variant ? 'Teams build useful tools.' : 'Teams share useful ideas.';
  const segments = [{ text: body }];
  const question = {
    id: `${typeId}-${variant}`,
    typeId,
    points: 2,
    stem: `직접 만든 연습 문제 ${variant}`,
    passageId: 'p1',
    segments,
    choices: words.map((word) => `They ${word}.`),
    answer: variant ? 5 : 1,
    explanation: '교사가 작성한 합성 해설입니다.',
    evidence: [{ quote: body }],
    reviewed: false,
  };
  if (typeId === 'mood_change') question.choices = words.map((word) => `${word} → calm`);
  if (typeId === 'implied_meaning')
    return { ...question, segments: [{ text: body, style: 'underline' }] };
  if (typeId === 'grammar' || typeId === 'vocab_context')
    return {
      ...question,
      segments: words.map((text, index) => ({
        text,
        style: 'underline',
        mark: { kind: 'circled', index: index + 1 },
      })),
      choices: words,
    };
  if (typeId === 'long_vocab' || typeId === 'reference')
    return {
      ...question,
      segments: words.map((text, index) => ({
        text,
        style: 'underline',
        mark: { kind: 'letter', index: index + 1 },
      })),
      choices: ['(a)', '(b)', '(c)', '(d)', '(e)'],
    };
  if (typeId === 'blank')
    return { ...question, segments: [{ text: body }, { text: '', style: 'blank' }] };
  if (typeId === 'irrelevant')
    return {
      ...question,
      segments: words.map((word, index) => ({
        text: `Teams ${word}.`,
        mark: { kind: 'circled', index: index + 1 },
      })),
    };
  if (typeId === 'insertion')
    return {
      ...question,
      given: 'Another team listens.',
      segments: words.flatMap((text, index) => [
        { text: `Teams ${text}.` },
        { text: '', mark: { kind: 'slot', index: index + 1 } },
      ]),
    };
  if (typeId === 'order' || typeId === 'long_order') {
    const labels = typeId === 'order' ? ['A', 'B', 'C'] : ['A', 'B', 'C', 'D'];
    const choices =
      typeId === 'order'
        ? ['(A)-(B)-(C)', '(A)-(C)-(B)', '(B)-(A)-(C)', '(B)-(C)-(A)', '(C)-(A)-(B)']
        : ['(B)-(C)-(D)', '(B)-(D)-(C)', '(C)-(B)-(D)', '(C)-(D)-(B)', '(D)-(B)-(C)'];
    return {
      ...question,
      given: body,
      parts: labels.map((label, index) => ({
        label,
        segments: [{ text: `Teams ${words[index]}.` }],
      })),
      choices,
    };
  }
  if (typeId === 'summary')
    return {
      ...question,
      data: {
        summary: [
          { text: 'Teams ' },
          { text: '', style: 'blank', mark: { kind: 'letter', index: 1 } },
          { text: ' and ' },
          { text: '', style: 'blank', mark: { kind: 'letter', index: 2 } },
          { text: '.' },
        ],
      },
      choices: words.map((word) => `(A) ${word} (B) cooperate`),
    };
  return question;
}

export function invalidFixtures(typeId: FixtureType): unknown[] {
  const good = questionFixture(typeId);
  const badAnswer = { ...good, answer: 6 };
  if (
    ['grammar', 'vocab_context', 'irrelevant', 'long_vocab', 'reference', 'insertion'].includes(
      typeId,
    )
  ) {
    return [badAnswer, { ...good, segments: [{ text: 'No structural marks.' }] }];
  }
  if (typeId === 'implied_meaning' || typeId === 'blank')
    return [badAnswer, { ...good, segments: [{ text: 'No required style.' }] }];
  if (typeId === 'order' || typeId === 'long_order')
    return [
      badAnswer,
      { ...good, parts: [{ label: 'A', segments: [{ text: 'Only one part.' }] }] },
    ];
  if (typeId === 'summary')
    return [badAnswer, { ...good, data: { summary: [{ text: 'No blanks.' }] } }];
  return [badAnswer, { ...good, choices: ['same', 'same', 'third', 'fourth', 'fifth'] }];
}
