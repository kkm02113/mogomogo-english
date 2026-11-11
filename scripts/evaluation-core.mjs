export const CANDIDATE_MODELS = [
  'anthropic/claude-sonnet-5',
  'openai/gpt-6-sol',
  'google/gemini-3.1-flash-lite',
];

export function ensureEvaluationReady(key, passages) {
  if (!key) throw new Error('OpenRouter 키가 필요합니다. 환경 변수로만 연결하세요.');
  if (!Array.isArray(passages) || passages.length < 20)
    throw new Error('권한이 확인된 지문 20개 이상이 필요합니다.');
  const ids = new Set();
  for (const passage of passages) {
    if (
      typeof passage.id !== 'string' ||
      !passage.id ||
      ids.has(passage.id) ||
      typeof passage.passage !== 'string' ||
      passage.passage.trim().split(/\s+/).length < 50 ||
      !Array.isArray(passage.types) ||
      ![3, 5, 10].includes(passage.count)
    )
      throw new Error('평가 지문 ID, 50단어 길이, 유형, 문항 수를 확인해 주세요.');
    ids.add(passage.id);
  }
}

export function prepareRuns(passages, models = CANDIDATE_MODELS, seed = Date.now()) {
  if (new Set(models).size !== models.length || models.length < 2 || models.length > 26)
    throw new Error('서로 다른 모델 두 개 이상이 필요합니다.');
  let state = seed >>> 0;
  const random = () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 2 ** 32;
  };
  const shuffled = [...models];
  for (let index = shuffled.length - 1; index > 0; index--) {
    const other = Math.floor(random() * (index + 1));
    [shuffled[index], shuffled[other]] = [shuffled[other], shuffled[index]];
  }
  const aliases = Object.fromEntries(
    shuffled.map((model, index) => [String.fromCharCode(65 + index), model]),
  );
  const runs = passages.flatMap((input) =>
    Object.entries(aliases).map(([candidate, model]) => ({
      passageId: input.id,
      candidate,
      model,
      input,
    })),
  );
  return { runs, aliases };
}

export function publicRun(run) {
  return {
    passageId: run.passageId,
    candidate: run.candidate,
    sourcePassage: run.input.passage,
    types: run.input.types,
    difficulty: run.input.difficulty,
    count: run.input.count,
    output: run.output ?? null,
  };
}

export function scoreSummary(rows) {
  const grouped = {};
  for (const row of rows) (grouped[row.candidate] ||= []).push(row);
  const result = {};
  for (const [candidate, entries] of Object.entries(grouped)) {
    const mean = (field) =>
      entries.reduce((sum, row) => sum + Number(row[field] || 0), 0) / entries.length;
    result[candidate] = {
      count: entries.length,
      wrongAnswerRate: mean('wrongAnswer'),
      multipleValidRate: mean('multipleValid'),
      unsupportedEvidenceRate: mean('unsupportedEvidence'),
      meanDistractorPlausibility: mean('distractorPlausibility'),
      meanEditMinutes: mean('editMinutes'),
      adoptionRate: mean('adopted'),
    };
  }
  return result;
}
