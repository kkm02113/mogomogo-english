import { z } from 'zod';
import { canExportV2, examV2Schema, type ExamV2 } from '../domain/exam-v2.ts';
import { ApiError, failure, readBody } from '../http.ts';
import { layoutProfileSchema, type LayoutProfile } from './profile.ts';
import type { RenderVariant } from './types.ts';

const schema = z
  .object({
    exam: examV2Schema,
    variant: z.enum(['student', 'answer-key', 'teacher']),
    profile: layoutProfileSchema.optional(),
  })
  .strict();
type Dependencies = {
  authenticate: () => Promise<unknown>;
  loadLayout?: (id: string) => Promise<LayoutProfile>;
  render: (
    exam: ExamV2,
    variant: RenderVariant,
    profile?: LayoutProfile,
    signal?: AbortSignal,
  ) => Promise<Uint8Array>;
};
export function createRenderHandler({ authenticate, loadLayout, render }: Dependencies) {
  return async function POST(request: Request): Promise<Response> {
    try {
      const { exam, variant, profile } = schema.parse(await readBody(request, 2_000_000));
      if (!canExportV2(exam)) throw new ApiError('모든 문항의 검토와 경고 확인을 마쳐 주세요.');
      const layoutId = exam.settings.layoutProfileId;
      if (layoutId && !loadLayout) throw new ApiError('저장한 양식을 찾을 수 없습니다.', 404);
      if (!exam.sample && !layoutId) await authenticate();
      const selected = layoutId ? await loadLayout!(layoutId) : profile;
      const bytes = await render(exam, variant, selected, request.signal);
      const name = `${exam.title.replace(/[\\/:*?"<>|\u0000-\u001f\u007f]/g, '_')}.pdf`;
      return new Response(new Uint8Array(bytes), {
        headers: {
          'Content-Type': 'application/pdf',
          'Cache-Control': 'no-store',
          'Content-Disposition': `inline; filename="exam.pdf"; filename*=UTF-8''${encodeURIComponent(name).replace(/[!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`)}`,
        },
      });
    } catch (error) {
      return failure(error);
    }
  };
}
