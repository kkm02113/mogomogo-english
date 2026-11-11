import test from 'node:test';
import assert from 'node:assert/strict';
import { reserveReferenceUpload } from '../lib/references/store.ts';

test('reservation rejects oversize and unsupported files before database access', async () => {
  const client = {
    rpc: () => {
      throw new Error('should not reach database');
    },
  };
  await assert.rejects(
    reserveReferenceUpload(client as never, {
      filename: 'large.pdf',
      mime: 'application/pdf',
      size: 20 * 1024 * 1024 + 1,
    }),
    /20MB/,
  );
  await assert.rejects(
    reserveReferenceUpload(client as never, {
      filename: 'old.hwp',
      mime: 'application/octet-stream',
      size: 100,
    }),
    /PDF|DOCX|TXT|HWPX/,
  );
});

test('photo upload uses the same private reservation boundary', async () => {
  const client = {
    rpc: async (_name: string, args: Record<string, unknown>) => {
      assert.equal(args.p_filename, 'worksheet.jpg');
      return { data: [{ id: 'photo-id', storage_path: 'owner/photo-id.jpg' }], error: null };
    },
  };
  assert.deepEqual(
    await reserveReferenceUpload(client as never, {
      filename: 'worksheet.jpg',
      mime: 'image/jpeg',
      size: 1024,
    }),
    { id: 'photo-id', storagePath: 'owner/photo-id.jpg' },
  );
});

test('reservation uses one caller-scoped RPC and returns its private path', async () => {
  let calls = 0;
  const client = {
    rpc: async (name: string, args: Record<string, unknown>) => {
      calls++;
      assert.equal(name, 'reserve_reference_upload');
      assert.equal(args.p_filename, 'unit.pdf');
      assert.equal(args.p_size, 1234);
      return { data: [{ id: 'doc-id', storage_path: 'owner-id/doc-id.pdf' }], error: null };
    },
  };
  assert.deepEqual(
    await reserveReferenceUpload(client as never, {
      filename: 'unit.pdf',
      mime: 'application/pdf',
      size: 1234,
    }),
    { id: 'doc-id', storagePath: 'owner-id/doc-id.pdf' },
  );
  assert.equal(calls, 1);
});

test('unauthed and full accounts cannot reserve another upload', async () => {
  for (const message of ['authentication required', 'reference quota exceeded']) {
    const client = { rpc: async () => ({ data: null, error: { message } }) };
    await assert.rejects(
      reserveReferenceUpload(client as never, {
        filename: 'unit.txt',
        mime: 'text/plain',
        size: 100,
      }),
    );
  }
});
