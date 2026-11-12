import { requireUser } from '@/lib/auth';
import { createExamHandlers } from '@/lib/domain/exams-handler';

export const { GET, POST, DELETE } = createExamHandlers({ requireUser });
