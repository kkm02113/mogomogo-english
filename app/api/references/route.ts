import { z } from 'zod';
import { requireUser } from '@/lib/auth';
import { checkOrigin, failure, jsonResponse } from '@/lib/http';
import { deleteReference, listReferences, searchReferenceChunks } from '@/lib/references/search';
import { mockPreviewEnabled, requirePreviewSession } from '@/lib/preview/session';

export async function GET(request: Request) {
  try {
    if (mockPreviewEnabled()) {
      await requirePreviewSession();
      return jsonResponse({ documents: [], hits: [] });
    }
    const { client } = await requireUser();
    const url = new URL(request.url);
    const query = url.searchParams.get('query');
    if (query) {
      const types = url.searchParams
        .getAll('type')
        .filter((type) =>
          ['order', 'grammar', 'topic', 'content', 'bracket', 'writing'].includes(type),
        );
      return jsonResponse({ hits: await searchReferenceChunks(client, query, types) });
    }
    return jsonResponse({ documents: await listReferences(client) });
  } catch (error) {
    return failure(error);
  }
}

export async function DELETE(request: Request) {
  try {
    checkOrigin(request);
    const { client } = await requireUser();
    const id = z.string().uuid().parse(new URL(request.url).searchParams.get('id'));
    await deleteReference(client, id);
    return jsonResponse({ deleted: true });
  } catch (error) {
    return failure(error);
  }
}
