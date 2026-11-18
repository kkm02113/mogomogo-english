const form = document.querySelector('#observation');
const mark = document.querySelector('#mark');
const stop = document.querySelector('#stop');
const timing = document.querySelector('#timing');
const stageList = document.querySelector('#stages');
const download = document.querySelector('#export');
const comparison = document.querySelector('#comparison');
const consent = form.elements.comparisonConsent;
const stages = [
  ['passages', '지문 준비 완료'],
  ['blueprint', '구성표 확인 완료'],
  ['generation', '생성 결과 열림'],
  ['review', '문항과 경고 확인 완료'],
  ['firstPdf', '첫 PDF 다운로드 완료'],
];
const times = {};
let started = null;
let outcome = null;
let elapsedSeconds = null;
let stage = 0;

function elapsed() {
  return Math.round((performance.now() - started) / 1000);
}

function finish(value) {
  outcome = value;
  elapsedSeconds = times.firstPdf ?? elapsed();
  mark.disabled = true;
  stop.disabled = true;
  download.disabled = false;
  timing.textContent = value === 'completed' ? '첫 PDF 기록 완료' : '중단 시각 기록 완료';
}

mark.addEventListener('click', () => {
  if (started === null) {
    started = performance.now();
    timing.textContent = '관찰 중 · 시작 후 누적 시간을 기록합니다.';
    stop.disabled = false;
  } else {
    const [key, label] = stages[stage];
    times[key] = elapsed();
    const item = document.createElement('li');
    item.textContent = label + ' · ' + times[key] + '초';
    stageList.append(item);
    stage++;
  }
  if (stage === stages.length) finish('completed');
  else mark.textContent = stages[stage][1];
});

stop.addEventListener('click', () => finish('stopped'));

consent.addEventListener('change', () => {
  comparison.hidden = !consent.checked;
  for (const field of [form.elements.before, form.elements.after]) {
    field.disabled = !consent.checked;
    field.required = consent.checked;
    if (!consent.checked) field.value = '';
  }
});

form.addEventListener('submit', (event) => {
  event.preventDefault();
  if (!outcome || !form.reportValidity()) return;
  const data = new FormData(form);
  const result = {
    version: 1,
    mode: 'mock',
    outcome,
    elapsedSeconds,
    firstPdfSeconds: times.firstPdf ?? null,
    stageSeconds: times,
    modifiedQuestions: Number(data.get('modified')),
    answerErrors: Number(data.get('answerErrors')),
    blockedStages: data.getAll('blocker'),
    reuse: data.get('reuse'),
    payment: data.get('payment'),
    ...(consent.checked && {
      comparison: {
        beforeAnswerErrors: Number(data.get('before')),
        afterAnswerErrors: Number(data.get('after')),
      },
    }),
  };
  const url = URL.createObjectURL(
    new Blob([JSON.stringify(result, null, 2) + '\n'], {
      type: 'application/json',
    }),
  );
  const link = document.createElement('a');
  link.href = url;
  link.download = 'w10a-observation.json';
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 0);
});
