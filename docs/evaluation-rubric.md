# 고2 영어 문항 모델 블라인드 평가

상태: **평가 대기**. 운영자 OpenRouter 키와 사용·전송 권한이 확인된 영어 지문 20개 이상이 아직 연결되지 않았다. 따라서 현재 우승 모델이나 품질 개선 수치를 주장하지 않는다.

## 비교 후보 (2026-10-01 확인)

| 별칭 공개 전 모델 ID | 역할 | OpenRouter 표시 입력/출력 비용 (100만 토큰) |
| --- | --- | --- |
| [`anthropic/claude-sonnet-5`](https://openrouter.ai/anthropic/claude-sonnet-5) | 품질 우선 가설 | $2 / $10 |
| [`openai/gpt-6-sol`](https://openrouter.ai/openai/gpt-6-sol) | 동급 가격 대조 | $2 / $10 |
| [`google/gemini-3.1-flash-lite`](https://openrouter.ai/google/gemini-3.1-flash-lite) | 비용 기준선 | $0.25 / $1.50 |

가격·이용 가능 여부는 평가 당일 다시 확인한다. 모델 소개의 일반 벤치마크는 고2 영어 모의고사 문항 품질의 증거로 쓰지 않는다.

## 평가 지문

최소 20개를 준비한다. [지문 선정 근거](research/2026-09-30-mock-exam-source-and-model.md)에 따라 심리·과학·사회·경제·언어·기술 소재를 섞고, 사례→원리, 조건·반례, 인과, 대조, 문장 간 연결을 고르게 포함한다. 교사 자작 또는 명시적 사용 권한이 있는 지문만 쓴다. 공개 기출 지문 전체를 수집해 평가 입력으로 복제하지 않는다. 각 지문은 50단어 이상이며 근거가 한 문장에만 몰리지 않아야 한다.

입력 JSON 예시:

```json
[
  {"id":"passage-01","passage":"<권한 있는 50단어 이상 영어 지문>","types":["topic","content"],"difficulty":"보통","count":3}
]
```

## 실행과 채점

1. 운영자가 로컬 환경 변수 `OPENROUTER_API_KEY`를 연결한다. 채팅·JSON·CSV에 키를 넣지 않는다.
2. `npm run evaluate:models -- --input <passages.json> --out outputs/model-evaluation --confirm-rights`를 실행한다. 도구는 동일한 지문과 프롬프트를 세 모델에 보내고, 교사용 `blind-candidates.jsonl`, `scores-template.csv`를 만든다. `private-model-key.json`은 모델 대응표이므로 채점이 끝날 때까지 평가자에게 주지 않는다.
3. 두 교사가 각 문항을 독립적으로 평가한다. `wrong_answer`, `multiple_valid`, `unsupported_evidence`, `adopted`는 0/1, `distractor_plausibility`는 1~5, `edit_minutes`는 실제 수정 시간(분)을 적는다. 정답·해설 오류의 구체 근거를 별도 메모로 남긴다.
4. 채점표를 완성한 뒤 `npm run evaluate:models -- --scores <completed.csv> --out outputs/model-evaluation`로 별칭별 평균을 집계한다. 그다음 비공개 대응표를 열어 모델 이름을 확인한다.
5. **정답 오류와 복수 정답률**을 1차 기준, 교사 수정 시간과 채택률을 2차 기준으로 모델을 정한다. 비용은 품질이 비슷할 때 최종 선택 기준으로 쓴다. 평가 날짜, 사용 모델 버전, 표본 수, 비용을 이 문서에 기록한 뒤 `OPENROUTER_MODEL`을 설정한다.

## 결과 기록

| 항목 | 결과 |
| --- | --- |
| 평가 날짜 | 미실시 |
| 지문 수 / 교사 수 | 0 / 0 |
| 최종 모델 | 미선정 |
| 정답 오류·복수 정답·근거 오류 | 미측정 |
| 교사 수정 시간·문항 채택률 | 미측정 |
| 실제 청구 비용 | 미측정 |
