export const questionTypes = [
  { id: 'order', label: '순서 배열', description: '글의 자연스러운 흐름', symbol: 'A → B' },
  { id: 'grammar', label: '어법·문법', description: '정확한 문법과 표현', symbol: 'Aa' },
  { id: 'topic', label: '주제·요지', description: '글의 핵심 생각 찾기', symbol: '◎' },
  { id: 'content', label: '내용 파악', description: '내용 일치와 불일치', symbol: '✓' },
  { id: 'bracket', label: '괄호 치기', description: '문장 구조와 의미 단위', symbol: '(  )' },
  { id: 'writing', label: '주제문 쓰기', description: '내 언어로 핵심 정리', symbol: '✎' },
] as const;
export type QuestionType = (typeof questionTypes)[number]['id'];
export type Question = {
  id: string;
  type: QuestionType;
  prompt: string;
  passage: string;
  choices: string[];
  answer: string;
  explanation: string;
  evidence: string;
  reviewed: boolean;
};
export type QualityWarning = {
  id: string;
  questionId: string;
  reason: string;
  evidence: string;
  acknowledgedAt: string | null;
};
export type Exam = {
  id: string;
  title: string;
  passage: string;
  difficulty: string;
  questions: Question[];
  createdAt: string;
  sample: boolean;
  generation?: {
    model: string;
    generatedAt: string;
    references: { documentId: string; page: number | null }[];
    webSources?: { title: string; url: string }[];
  };
  qualityWarnings?: QualityWarning[];
};
export const typeLabel = (type: string) => questionTypes.find((t) => t.id === type)?.label || type;
export function validQuestion(q: Question): boolean {
  if (!q || !questionTypes.some((t) => t.id === q.type)) return false;
  if (
    ![q.prompt, q.passage, q.answer, q.explanation, q.evidence].every(
      (v) => typeof v === 'string' && v.trim().length > 0 && v.length <= 16000,
    )
  )
    return false;
  if (!Array.isArray(q.choices)) return false;
  if (q.type === 'writing' || q.type === 'bracket') return q.choices.length === 0;
  return (
    q.choices.length === 5 &&
    q.choices.every((v) => typeof v === 'string' && v.trim().length > 0 && v.length <= 2000) &&
    new Set(q.choices.map((v) => v.trim().toLowerCase())).size === 5 &&
    /^[1-5]$/.test(q.answer)
  );
}
export function parseQuestions(
  content: string,
  expectedCount: number,
  requestedTypes: string[],
): Question[] {
  let data;
  try {
    data = JSON.parse(
      content
        .trim()
        .replace(/^```(?:json)?\s*/i, '')
        .replace(/\s*```$/, ''),
    );
  } catch {
    throw new Error('AI 응답 형식이 올바르지 않습니다. 다시 생성해 주세요.');
  }
  if (!Array.isArray(data.questions) || data.questions.length !== expectedCount)
    throw new Error('요청한 문항 수를 모두 생성하지 못했습니다. 다시 시도해 주세요.');
  const result: Question[] = data.questions.map((q: Question) => {
    const passage =
      typeof q.passage === 'string'
        ? q.passage.replace(/\(([1-5])\)(?=\S)/g, (_, n: string) => '①②③④⑤'[Number(n) - 1])
        : q.passage;
    let choices = Array.isArray(q.choices)
      ? q.choices.map((choice) =>
          typeof choice === 'string'
            ? choice.replace(/^\s*(?:[1-5][.)]|[①②③④⑤])\s*/u, '').trim()
            : choice,
        )
      : q.choices;
    if (
      q.type === 'grammar' &&
      Array.isArray(choices) &&
      choices.length === 5 &&
      choices.every((choice, index) => choice === String(index + 1))
    ) {
      const marked =
        typeof passage === 'string'
          ? [...passage.matchAll(/[①②③④⑤]\s*([A-Za-z][A-Za-z'-]*)/g)].map((match) => match[1])
          : [];
      if (marked.length === 5) choices = marked;
    }
    return {
      id: crypto.randomUUID(),
      type: q.type,
      prompt: q.prompt,
      passage,
      choices,
      answer: String(q.answer),
      explanation: q.explanation,
      evidence: q.evidence,
      reviewed: false,
    };
  });
  if (
    !result.every((q) => validQuestion(q) && requestedTypes.includes(q.type)) ||
    !requestedTypes.every((t) => result.some((q) => q.type === t))
  )
    throw new Error('문항 형식 검사를 통과하지 못했습니다. 다시 생성해 주세요.');
  return result;
}
export function canExport(exam: Exam): boolean {
  return (
    !!exam.title.trim() &&
    exam.questions.length > 0 &&
    exam.questions.every((q) => q.reviewed && validQuestion(q)) &&
    !(exam.qualityWarnings || []).some((w) => !w.acknowledgedAt)
  );
}
