import { jsonResponse } from '@/lib/http';

export async function POST() {
  return jsonResponse({ error: 'AI 키 연결 전입니다. 예시 시험지로 편집과 PDF 기능을 이용해 주세요.' }, 503);
}
