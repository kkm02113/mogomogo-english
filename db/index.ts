import { env } from 'cloudflare:workers';
export function getDb():D1Database { if(!env.DB)throw new Error('저장 서버를 준비 중입니다. 잠시 후 다시 시도해 주세요.');return env.DB as D1Database; }
