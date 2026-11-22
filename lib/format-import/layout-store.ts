import { requireUser } from '../auth.ts';
import { ApiError } from '../http.ts';
import type { LayoutStore } from './layout-handler.ts';
import { layoutQuota, savedLayoutSchema } from './layout-workspace.ts';

export async function ownedLayout(id: string) {
  const { client, userId } = await requireUser();
  const { data, error } = await client
    .from('layout_profiles')
    .select('id,name,profile')
    .eq('id', id)
    .eq('owner_id', userId)
    .is('deleted_at', null)
    .maybeSingle();
  if (error) throw new ApiError('저장한 양식을 불러오지 못했습니다.', 503);
  if (!data) throw new ApiError('저장한 양식을 찾을 수 없습니다.', 404);
  return savedLayoutSchema.parse(data);
}

export async function getLayoutStore(): Promise<LayoutStore> {
  const { client, userId } = await requireUser();
  return {
    async list() {
      const { data, error } = await client
        .from('layout_profiles')
        .select('id,name,profile')
        .eq('owner_id', userId)
        .is('deleted_at', null)
        .order('updated_at', { ascending: false })
        .limit(layoutQuota);
      if (error) throw new ApiError('저장한 양식을 불러오지 못했습니다.', 503);
      return (data ?? []).flatMap((row) => {
        const parsed = savedLayoutSchema.safeParse(row);
        return parsed.success ? [parsed.data] : [];
      });
    },
    async save({ id, name, profile }) {
      const { error } = await client.rpc('save_layout_profile', {
        p_id: id,
        p_name: name,
        p_profile: profile,
      });
      if (error?.message === 'layout quota exceeded')
        throw new ApiError('양식은 20개까지 저장할 수 있습니다. 기존 양식을 정리해 주세요.', 409);
      if (error?.message === 'layout id unavailable')
        throw new ApiError('이 양식을 저장할 수 없습니다. 파일을 다시 분석해 주세요.', 409);
      if (error) throw new ApiError('양식을 저장하지 못했습니다.', 503);
      return { id, name, profile };
    },
    async remove(id) {
      const { data, error } = await client.rpc('remove_layout_profile', { p_id: id });
      if (error) throw new ApiError('양식을 삭제하지 못했습니다.', 503);
      return data === true;
    },
  };
}
