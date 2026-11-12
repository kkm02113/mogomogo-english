// Shared comparison representation only; this is not the production renderer contract.
import { effectiveSegments } from '../../../lib/domain/question-body.ts';
export const plain = (text) => [{ text }];
export function runs(segments) {
  return segments.map((s) => ({
    text:
      (s.mark?.kind === 'circled'
        ? '①②③④⑤'[s.mark.index - 1]
        : s.mark?.kind === 'slot'
          ? `( ${'①②③④⑤'[s.mark.index - 1]} )`
          : s.mark?.kind === 'letter'
            ? `(${(s.mark.letterCase === 'upper' ? 'ABCDE' : 'abcde')[s.mark.index - 1]})`
            : '') +
      (s.style === 'blank' ? '\u00a0\u00a0\u00a0\u00a0\u00a0\u00a0\u00a0\u00a0' : s.text),
    underline: s.style === 'underline' || s.style === 'blank',
  }));
}
export function documentFor(exam) {
  const body = (q) => {
    const p = exam.passages.find((p) => p.id === q.passageId);
    if (q.typeId === 'order' || q.typeId === 'long_order')
      return [
        ...(q.given ? [{ runs: plain(q.given), box: true }] : []),
        ...q.parts.map((part) => ({
          runs: [...plain(`(${part.label}) `), ...runs(part.segments)],
        })),
      ];
    return [
      ...(q.given ? [{ runs: plain(q.given), box: true }] : []),
      { runs: runs(effectiveSegments(q, p)) },
    ];
  };
  const question = (q, index, omitBody = false) => [
    {
      runs: plain(`${q.number ?? exam.settings.startNumber + index}. ${q.stem} [${q.points}점]`),
      role: 'stem',
    },
    ...(!omitBody ? body(q) : []),
    ...(q.data?.summary
      ? [
          {
            runs: runs(q.data.summary).map((r) => ({
              ...r,
              text: r.text.replace(/\(([ab])\)/g, (_, x) => `(${x.toUpperCase()})`),
            })),
            box: true,
          },
        ]
      : []),
    ...(q.glosses
      ? [
          {
            runs: plain(q.glosses.map((g) => `* ${g.term}: ${g.meaning}`).join('  ')),
            role: 'gloss',
          },
        ]
      : []),
    ...q.choices.map((choice, i) => ({ runs: plain(`${'①②③④⑤'[i]} ${choice}`), role: 'choice' })),
    ...(!q.choices.length
      ? Array.from({ length: 5 }, () => ({
          runs: [{ text: '\u00a0'.repeat(45), underline: true }],
          role: 'answer',
        }))
      : []),
  ];
  const consumed = new Set();
  const blocks = [];
  exam.questions.forEach((q, index) => {
    if (consumed.has(q.id)) return;
    const group = exam.groups.find((g) => g.questionIds.includes(q.id));
    if (!group) {
      blocks.push({ id: q.id, paragraphs: question(q, index) });
      return;
    }
    const members = group.questionIds.map((id) => exam.questions.find((x) => x.id === id));
    members.forEach((m) => consumed.add(m.id));
    const numbers = members.map(
      (m) => m.number ?? exam.settings.startNumber + exam.questions.indexOf(m),
    );
    blocks.push({
      id: group.id,
      group: true,
      paragraphs: [
        { runs: plain(`[${numbers[0]}~${numbers.at(-1)}] ${group.instruction}`), role: 'stem' },
        ...body(q),
        ...members.flatMap((m) => question(m, exam.questions.indexOf(m), true)),
      ],
    });
  });
  return {
    title: exam.title,
    header: `${exam.settings.academyName} 고${exam.settings.grade} 영어 실전 연습 제${exam.settings.round}회`,
    blocks,
  };
}
