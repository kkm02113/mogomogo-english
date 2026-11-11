import test from 'node:test';
import assert from 'node:assert/strict';
import {
  makeSearchQuery,
  searchReferenceChunks,
  deleteReference,
} from '../lib/references/search.ts';

test('passage search uses a bounded OR query and caller-scoped RPC', async () => {
  assert.equal(
    makeSearchQuery('Students compare evidence and explain their choices.'),
    'students OR compare OR evidence OR explain OR their OR choices',
  );
  const client = {
    rpc: async (name: string, args: Record<string, unknown>) => {
      assert.equal(name, 'search_reference_chunks');
      assert.equal(args.p_limit, 5);
      assert.deepEqual(args.p_types, ['topic']);
      return {
        data: [
          {
            document_id: 'doc',
            filename: 'unit.pdf',
            page_number: 3,
            text: 'Evidence supports a claim.',
          },
        ],
        error: null,
      };
    },
  };
  assert.deepEqual(
    await searchReferenceChunks(client as never, 'Students compare evidence.', ['topic'], 99),
    [{ documentId: 'doc', filename: 'unit.pdf', page: 3, text: 'Evidence supports a claim.' }],
  );
});

test('deletion clears search chunks before removing Storage, and finalizes last', async () => {
  const steps: string[] = [];
  const client = {
    rpc: async (name: string) => {
      steps.push(name);
      return { data: name === 'mark_reference_deleting' ? 'owner/doc.pdf' : true, error: null };
    },
    storage: {
      from: () => ({
        remove: async (paths: string[]) => {
          steps.push(`remove:${paths[0]}`);
          return { error: null };
        },
      }),
    },
  };
  await deleteReference(client as never, 'doc');
  assert.deepEqual(steps, [
    'mark_reference_deleting',
    'remove:owner/doc.pdf',
    'finalize_reference_deletion',
  ]);
});

test('Storage failure leaves a retryable deleting row without finalization', async () => {
  const steps: string[] = [];
  const client = {
    rpc: async (name: string) => {
      steps.push(name);
      return { data: 'owner/doc.pdf', error: null };
    },
    storage: { from: () => ({ remove: async () => ({ error: { message: 'network' } }) }) },
  };
  await assert.rejects(deleteReference(client as never, 'doc'));
  assert.deepEqual(steps, ['mark_reference_deleting']);
});
