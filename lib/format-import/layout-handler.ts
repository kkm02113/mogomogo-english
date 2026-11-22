import { z } from 'zod';
import { ApiError, checkOrigin, failure, jsonResponse, readBody } from '../http.ts';
import { saveLayoutSchema, type SavedLayout, type SaveLayout } from './layout-workspace.ts';

export type LayoutStore = {
  list: () => Promise<SavedLayout[]>;
  save: (input: SaveLayout) => Promise<SavedLayout>;
  remove: (id: string) => Promise<boolean>;
};

export function createLayoutHandlers(getStore: () => Promise<LayoutStore>) {
  return {
    async GET() {
      try {
        const store = await getStore();
        return jsonResponse({ layouts: await store.list() });
      } catch (error) {
        return failure(error);
      }
    },
    async POST(request: Request) {
      try {
        checkOrigin(request);
        const store = await getStore();
        const input = saveLayoutSchema.parse(await readBody(request, 32_000));
        return jsonResponse({ layout: await store.save(input) }, 201);
      } catch (error) {
        return failure(error);
      }
    },
    async DELETE(request: Request) {
      try {
        checkOrigin(request);
        const store = await getStore();
        const { id } = z
          .object({ id: z.string().uuid() })
          .strict()
          .parse(await readBody(request, 512));
        if (!(await store.remove(id))) throw new ApiError('양식을 찾을 수 없습니다.', 404);
        return jsonResponse({ removed: true });
      } catch (error) {
        return failure(error);
      }
    },
  };
}
