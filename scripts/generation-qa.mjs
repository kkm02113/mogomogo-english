import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { MockGenerator } from '../lib/generation/pipeline.ts';
import { defaultExamSettings, canExportV2 } from '../lib/domain/exam-v2.ts';
import { registry } from '../lib/question-types/index.ts';

// Synthetic flow QA only: never import private references or credentials.
const output = resolve('outputs/w4-qa');
const typeIds = Object.keys(registry);
const request = {
  requestId: '00000000-0000-4000-8000-000000000004',
  title: 'Mock 구조 검증용 28문항',
  difficulty: '보통',
  settings: { ...defaultExamSettings, startNumber: 1 },
  passages: [{ id: 'qa-source', segments: [{ text: 'Teams share useful ideas.' }] }],
  slots: Array.from({ length: 28 }, (_, index) => {
    const group =
      index === 15 || index === 16 ? 'two' : index >= 17 && index <= 19 ? 'three' : null;
    return {
      id: `qa-item-${index + 1}`,
      typeId: typeIds[index % typeIds.length],
      passageId: 'qa-source',
      number: index + 1,
      points: 2,
      ...(group
        ? { groupId: `qa-${group}`, groupInstruction: '같은 합성 자료를 참고하세요.' }
        : {}),
    };
  }),
};

let transportCalls = 0;
const originalFetch = globalThis.fetch;
globalThis.fetch = async () => {
  transportCalls++;
  throw new Error('QA_NETWORK_FORBIDDEN');
};

async function run(name, options = {}, cancel = false) {
  const trace = [];
  const events = {};
  const controller = new AbortController();
  const timer = cancel ? setTimeout(() => controller.abort(), 15) : undefined;
  const started = performance.now();
  let done;
  let thrown = false;
  try {
    const generator = new MockGenerator({ ...options, onTrace: (event) => trace.push(event) });
    for await (const event of generator.generate(request, { signal: controller.signal })) {
      events[event.type] = (events[event.type] || 0) + 1;
      if (event.type === 'done') done = event;
    }
  } catch {
    thrown = true;
  } finally {
    clearTimeout(timer);
  }
  const calls = trace.filter((event) => event.type === 'call');
  const complete = trace.findLast((event) => event.type === 'complete');
  const exam = done?.exam;
  return {
    name,
    elapsedMs: Math.round(performance.now() - started),
    events,
    thrown,
    cancelled: controller.signal.aborted,
    questionCount: exam?.questions.length ?? 0,
    groups: exam?.groups.length ?? 0,
    partial: done?.partial ?? null,
    failedSlots: done?.failedSlots ?? [],
    warnings: exam?.qualityWarnings?.length ?? 0,
    reviewed: exam?.questions.filter((question) => question.reviewed).length ?? 0,
    acknowledged:
      exam?.qualityWarnings?.filter((warning) => warning.acknowledgedAt !== null).length ?? 0,
    exportAllowed: exam ? canExportV2(exam) : false,
    answers: [1, 2, 3, 4, 5].map(
      (key) => exam?.questions.filter((question) => Number(question.answer) === key).length ?? 0,
    ),
    verdicts: complete?.verdictCounts ?? null,
    callCount: complete?.callCount ?? calls.length,
    callsByStage: Object.fromEntries(
      ['draft', 'solve', 'critique'].map((stage) => [
        stage,
        calls.filter((call) => call.stage === stage).length,
      ]),
    ),
    models: [...new Set(calls.map((call) => call.model).filter(Boolean))],
    knownCostUsd: calls.every((call) => call.usage?.costUsd === 0) ? 0 : null,
  };
}

let scenarios;
try {
  scenarios = [
    await run('정상 28문항'),
    await run('풀이 파싱 실패', { scenario: 'malformed' }),
    await run('일부 단위 실패', { scenario: 'partial-failure' }),
    await run('모든 단위 실패', { scenario: 'all-failure' }),
    await run('호출 상한 10회', { callBudget: 10 }),
    await run('사용자 취소', { delayMs: 10 }, true),
    await run('실행 시간 상한', { delayMs: 10, deadlineMs: 15 }),
  ];
} finally {
  globalThis.fetch = originalFetch;
}

if (transportCalls) throw new Error('QA_NETWORK_GUARD_FAILED');
if (scenarios.some((item) => item.thrown)) throw new Error('QA_UNEXPECTED_THROW');
const cancellation = scenarios[5];
if (!cancellation.cancelled || cancellation.events.done || cancellation.questionCount)
  throw new Error('QA_CANCELLATION_FAILED');
const deadline = scenarios[6];
if (deadline.events.done) {
  if (
    !deadline.questionCount ||
    deadline.verdicts?.review !== deadline.questionCount ||
    deadline.failedSlots.length !== 28 - deadline.questionCount ||
    deadline.partial !== deadline.failedSlots.length > 0 ||
    deadline.events.error
  )
    throw new Error('QA_DEADLINE_FALLBACK_FAILED');
} else if (!deadline.events.error || deadline.questionCount || deadline.verdicts !== null) {
  throw new Error('QA_DEADLINE_FALLBACK_FAILED');
}
if (scenarios[0].questionCount !== 28 || scenarios[0].exportAllowed)
  throw new Error('QA_NORMAL_FLOW_FAILED');
if (Math.max(...scenarios[0].answers) - Math.min(...scenarios[0].answers) > 1)
  throw new Error('QA_ANSWER_DISTRIBUTION_FAILED');
if (scenarios[1].questionCount !== 28 || scenarios[1].verdicts?.review !== 28)
  throw new Error('QA_MALFORMED_VOTE_FALLBACK_FAILED');
if (
  scenarios[2].questionCount < 1 ||
  scenarios[2].questionCount >= 28 ||
  !scenarios[2].partial ||
  scenarios[2].failedSlots.length !== 28 - scenarios[2].questionCount
)
  throw new Error('QA_PARTIAL_FLOW_FAILED');
if (scenarios[3].questionCount || !scenarios[3].events.error || scenarios[3].events.done)
  throw new Error('QA_ALL_FAILURE_FAILED');
if (
  scenarios[4].callCount > 10 ||
  !scenarios[4].events.done ||
  !scenarios[4].questionCount ||
  scenarios[4].verdicts?.review !== scenarios[4].questionCount ||
  scenarios[4].failedSlots.length !== 28 - scenarios[4].questionCount
)
  throw new Error('QA_BUDGET_FAILED');
if (scenarios.some((item) => item.exportAllowed || item.reviewed || item.acknowledged))
  throw new Error('QA_HUMAN_REVIEW_GUARD_FAILED');
const report = {
  generatedAt: new Date().toISOString(),
  scope: 'synthetic Mock flow; supported registry types, not official 28-item coverage',
  request: { questions: 28, supportedTypes: typeIds.length, groups: 2 },
  qaTransportCalls: transportCalls,
  historicalRejectedSyntheticHttpAttempts: 1,
  deploymentCommands: 0,
  sourceBodiesPersisted: false,
  scenarios,
};
await mkdir(output, { recursive: true });
await writeFile(resolve(output, 'results.json'), `${JSON.stringify(report, null, 2)}\n`);
const rows = scenarios
  .map(
    (item) =>
      `<tr><td>${item.name}</td><td>${item.questionCount}</td><td>${item.callCount}</td><td>${
        item.verdicts
          ? Object.entries(item.verdicts)
              .map(([key, value]) => `${key} ${value}`)
              .join(' · ')
          : '결과 없음'
      }</td><td>${item.warnings}</td><td>${item.exportAllowed ? '허용' : '차단'}</td></tr>`,
  )
  .join('');
await writeFile(
  resolve(output, 'index.html'),
  `<!doctype html><html lang="ko"><meta charset="utf-8"><title>W4 Mock 실행 결과</title><style>body{font:17px/1.65 system-ui,sans-serif;background:#f5f7fa;color:#172435;padding:36px;margin:0}main{max-width:1120px;margin:auto}h1{font-size:32px}section{background:#fff;border:1px solid #dce3eb;border-radius:12px;padding:24px;margin:20px 0}table{width:100%;border-collapse:collapse}td,th{text-align:left;border-bottom:1px solid #e5eaf0;padding:12px 8px}.label,small{color:#526174}small{font-size:14px}.pass{color:#12623e}</style><main><div class="label">모고모고 · 로컬 QA · ${report.generatedAt}</div><h1>W4 생성 파이프라인 v2</h1><section><strong class="pass">같은 생성 흐름을 Mock으로 실행했습니다</strong><p>정상 ${scenarios[0].questionCount}문항 · ${scenarios[0].groups}묶음 · 지원 유형 ${typeIds.length}종<br>정답 번호 분포 ${scenarios[0].answers.join(' / ')} · 검토 완료 ${scenarios[0].reviewed} · 경고 확인 ${scenarios[0].acknowledged}<br>이번 QA 전송 센티널 호출 ${transportCalls}회 · 실제 모델 응답 사용 없음</p></section><section><table><tr><th>시나리오</th><th>남은 문항</th><th>Mock 작업 호출</th><th>판정</th><th>경고</th><th>출력</th></tr>${rows}</table></section><section><strong>검증 범위</strong><p>이 화면은 실제 로컬 실행의 숫자만 표시합니다. 제품 UI·운영 화면·실제 모델 품질 평가가 아닙니다.<br>도표·안내문은 W2b 범위이며, 위 28문항은 공식 구성 전체를 재현한 시험지가 아닙니다.<br>Vercel 배포·환경 변경·운영 SQL 없이 진행합니다. 대시보드는 로그인 제한으로 새로 확인하지 못했습니다.</p><small>초기 전송 차단 RED 테스트에는 합성 문장·가짜 키 HTTP 시도 1회가 있었고 실패했습니다. 차단 수정 후 이 QA는 네트워크 센티널 호출 0회를 확인합니다.</small></section></main></html>`,
);
process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
