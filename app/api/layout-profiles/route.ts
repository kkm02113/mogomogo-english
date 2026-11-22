import { createLayoutHandlers } from '@/lib/format-import/layout-handler';
import { getLayoutStore } from '@/lib/format-import/layout-store';

export const { GET, POST, DELETE } = createLayoutHandlers(getLayoutStore);
