import { toExamView, type Exam } from '@/lib/exam';

export async function api(url: string, options?: RequestInit) {
  const response = await fetch(url, options);
  let data: {
    error?: string;
    aiReady: boolean;
    preview?: boolean;
    signedIn?: boolean;
    email?: string;
    exams: Exam[];
    exam: Exam;
    partial?: boolean;
    failedSlots?: string[];
  };
  try {
    data = (await response.json()) as typeof data;
  } catch {
    throw new Error('서버에 연결하지 못했습니다. 잠시 후 다시 시도해 주세요.');
  }
  if (!response.ok) throw new Error(data.error || '요청을 처리하지 못했습니다.');
  if (data.exams) data.exams = data.exams.map(toExamView);
  if (data.exam) data.exam = toExamView(data.exam);
  return data;
}
