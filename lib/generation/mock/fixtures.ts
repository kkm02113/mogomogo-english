import type { GenerationSlot } from '../../contracts/generation.ts';
import { questionEvidenceText } from '../../domain/question-body.ts';
import { questionSchema } from '../../question-types/index.ts';
import { isVisualQuestionType } from '../../question-types/visual-data.ts';
import { mockVisualQuestion } from './visual-fixtures.ts';

// All text below is invented solely for this deterministic backend.
export function syntheticQuestion(slot: GenerationSlot) {
  const words = ['share', 'learn', 'help', 'grow', 'care'];
  const body = 'Teams share useful ideas.';
  const question: Record<string, unknown> = {
    id: slot.id,
    typeId: slot.typeId,
    number: slot.number,
    points: slot.points,
    stem: '합성 연습 문제입니다.',
    passageId: slot.passageId,
    segments: [{ text: body }],
    choices: words.map((word) => `They ${word}.`),
    answer: slot.typeId === 'legacy' ? '1' : 1,
    explanation: '합성 연습용 해설입니다.',
    evidence: [{ quote: body }],
    reviewed: false,
    provenance: { origin: 'ai-draft', model: 'mock/draft', seed: 'synthetic' },
  };
  if (isVisualQuestionType(slot.typeId)) {
    const { quote, ...visual } = mockVisualQuestion(slot.typeId);
    delete question.segments;
    const parsed = questionSchema.parse({ ...question, ...visual, evidence: [{ quote }] });
    const start = questionEvidenceText(parsed).indexOf(quote);
    return { ...parsed, evidence: [{ quote, start, end: start + quote.length }] };
  }
  if (slot.typeId === 'legacy') {
    question.legacyType = slot.legacyType;
    if (slot.legacyType === 'bracket' || slot.legacyType === 'writing') {
      question.choices = [];
      question.answer = slot.legacyType === 'bracket' ? 'share' : 'Teams share ideas.';
    }
  }
  if (slot.typeId === 'mood_change') question.choices = words.map((word) => `${word} → calm`);
  if (slot.typeId === 'implied_meaning') question.segments = [{ text: body, style: 'underline' }];
  if (slot.typeId === 'grammar' || slot.typeId === 'vocab_context') {
    question.segments = words.map((text, index) => ({
      text,
      style: 'underline',
      mark: { kind: 'circled', index: index + 1 },
    }));
    question.choices = words;
  }
  if (slot.typeId === 'long_vocab' || slot.typeId === 'reference') {
    question.segments = words.map((text, index) => ({
      text,
      style: 'underline',
      mark: { kind: 'letter', index: index + 1 },
    }));
    question.choices = ['(a)', '(b)', '(c)', '(d)', '(e)'];
  }
  if (slot.typeId === 'blank') question.segments = [{ text: body }, { text: '', style: 'blank' }];
  if (slot.typeId === 'irrelevant')
    question.segments = words.map((word, index) => ({
      text: `Teams ${word}.`,
      mark: { kind: 'circled', index: index + 1 },
    }));
  if (slot.typeId === 'insertion') {
    question.given = 'Another team listens.';
    question.segments = words.flatMap((text, index) => [
      { text: `Teams ${text}.` },
      { text: '', mark: { kind: 'slot', index: index + 1 } },
    ]);
  }
  if (slot.typeId === 'order' || slot.typeId === 'long_order') {
    const labels = slot.typeId === 'order' ? ['A', 'B', 'C'] : ['A', 'B', 'C', 'D'];
    question.given = body;
    question.parts = labels.map((label, index) => ({
      label,
      segments: [{ text: `Teams ${words[index]}.` }],
    }));
    question.choices =
      slot.typeId === 'order'
        ? ['(A)-(B)-(C)', '(A)-(C)-(B)', '(B)-(A)-(C)', '(B)-(C)-(A)', '(C)-(A)-(B)']
        : ['(B)-(C)-(D)', '(B)-(D)-(C)', '(C)-(B)-(D)', '(C)-(D)-(B)', '(D)-(B)-(C)'];
  }
  if (slot.typeId === 'summary') {
    question.data = {
      summary: [
        { text: 'Teams ' },
        { text: '', style: 'blank', mark: { kind: 'letter', index: 1 } },
        { text: ' and ' },
        { text: '', style: 'blank', mark: { kind: 'letter', index: 2 } },
        { text: '.' },
      ],
    };
    question.choices = words.map((word) => `(A) ${word} (B) cooperate`);
  }
  const parsed = questionSchema.parse(question);
  const text = questionEvidenceText(parsed);
  return { ...parsed, evidence: [{ quote: text, start: 0, end: text.length }] };
}
