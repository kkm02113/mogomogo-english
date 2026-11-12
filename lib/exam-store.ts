import type { SupabaseClient } from '@supabase/supabase-js';
import type { ExamV2 } from './domain/exam-v2.ts';
import { toExamV2 } from './domain/legacy.ts';
import { ApiError } from './http.ts';

export async function listExams(client: SupabaseClient): Promise<ExamV2[]> {
  const { data, error } = await client
    .from('exams')
    .select('data')
    .order('updated_at', { ascending: false })
    .limit(300);
  if (error) throw new ApiError('시험지를 불러오지 못했습니다.', 503);
  return (data || []).map((row) => toExamV2(row.data));
}

export async function saveExam(client: SupabaseClient, input: unknown): Promise<void> {
  const exam = toExamV2(input);
  const { error } = await client.rpc('save_exam', { p_id: exam.id, p_data: exam });
  if (!error) return;
  if (error.message.includes('exam quota exceeded'))
    throw new ApiError('시험지는 최대 300개까지 저장할 수 있어요.', 409);
  if (error.message.includes('exam id belongs to another user'))
    throw new ApiError('다른 계정의 시험지 ID와 겹칩니다. 새 시험지로 다시 만들어 주세요.', 409);
  throw new ApiError('시험지를 저장하지 못했습니다.', 503);
}

export async function deleteExam(client: SupabaseClient, id: string): Promise<boolean> {
  const { data, error } = await client.from('exams').delete().eq('id', id).select('id');
  if (error) throw new ApiError('시험지를 삭제하지 못했습니다.', 503);
  return !!data?.length;
}
