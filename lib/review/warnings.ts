import type { Exam, QualityWarning } from '../exam.ts';

export const editedQuestionReason =
  '문항 수정 후 사람 확인이 필요합니다. 이전 자동 풀이 기록은 수정 전 결과입니다.';
export const deletionReviewReason =
  '문항 삭제 후 남은 문항의 번호·누락·정답 분포를 다시 확인해 주세요.';
export const regenerationReviewReason =
  '모의 재생성은 합성 예시입니다. 전체 정답 분포와 근거 중복을 다시 확인해 주세요.';

export function modifiedQuestionIds(exam: Exam, browserIds: string[] = []) {
  return [
    ...new Set([
      ...browserIds,
      ...(exam.qualityWarnings || [])
        .filter((w) => w.reason === editedQuestionReason)
        .map((w) => w.questionId),
    ]),
  ];
}

// Existing v2 warnings have no scope field. Keep the known set-level warnings
// emitted by finalize() and this UI when their question anchor is removed.
export function isSetWideWarning(warning: QualityWarning) {
  return (
    warning.reason.startsWith('생성 누락 ') ||
    warning.reason === deletionReviewReason ||
    warning.reason === regenerationReviewReason
  );
}
