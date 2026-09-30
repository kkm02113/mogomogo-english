import { jsonResponse } from '@/lib/http';

const unavailable = () => jsonResponse({ error: '계정 저장 기능을 연결하는 중입니다.' }, 503);
export const GET = unavailable;
export const POST = unavailable;
export const DELETE = unavailable;
