import test from 'node:test';
import assert from 'node:assert/strict';
import { createClient } from '@supabase/supabase-js';

const url = process.env.TEST_SUPABASE_URL;
const key = process.env.TEST_SUPABASE_PUBLISHABLE_KEY;
const email = process.env.TEST_SUPABASE_EMAIL;
const password = process.env.TEST_SUPABASE_PASSWORD;
const available = !!(url && key && email && password);

async function signedClient() {
  const client = createClient(url!, key!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data, error } = await client.auth.signInWithPassword({
    email: email!,
    password: password!,
  });
  assert.ifError(error);
  assert.ok(data.user);
  return { client, userId: data.user.id };
}

test(
  'live database rejects direct exam inserts outside the quota RPC',
  { skip: !available },
  async () => {
    const { client, userId } = await signedClient();
    const id = crypto.randomUUID();
    const result = await client.from('exams').insert({ id, user_id: userId, data: {} });
    if (!result.error) await client.from('exams').delete().eq('id', id);
    assert.ok(result.error, 'authenticated direct insert unexpectedly succeeded');
  },
);

test(
  'live concurrent approval and deletion cannot restore searchable chunks',
  { skip: !available },
  async () => {
    const [{ client: approver }, { client: deleter }] = await Promise.all([
      signedClient(),
      signedClient(),
    ]);
    for (let iteration = 0; iteration < 20; iteration++) {
      const reservation = await approver.rpc('reserve_reference_upload', {
        p_filename: `race-${iteration}.txt`,
        p_mime: 'text/plain',
        p_size: 128,
      });
      assert.ifError(reservation.error);
      const id = reservation.data?.[0]?.id as string | undefined;
      assert.ok(id);
      try {
        const extracted = await approver.rpc('set_reference_extraction_status', {
          p_id: id,
          p_status: 'extracted',
        });
        assert.ifError(extracted.error);
        assert.equal(extracted.data, true);
        const [approval, deletion] = await Promise.all([
          approver.rpc('approve_reference_document', {
            p_id: id,
            p_paragraphs: [
              { text: 'Students compare evidence before selecting an answer.', page: 1 },
            ],
            p_types: ['content'],
          }),
          deleter.rpc('mark_reference_deleting', { p_id: id }),
        ]);
        assert.ifError(deletion.error);
        if (approval.error) assert.match(approval.error.message, /not extracted/);
        const document = await approver
          .from('reference_documents')
          .select('status')
          .eq('id', id)
          .single();
        assert.ifError(document.error);
        assert.equal(document.data.status, 'deleting');
        const chunks = await approver.from('reference_chunks').select('id').eq('document_id', id);
        assert.ifError(chunks.error);
        assert.equal(chunks.data.length, 0);
      } finally {
        await approver.rpc('mark_reference_deleting', { p_id: id });
        await approver.rpc('finalize_reference_deletion', { p_id: id });
      }
    }
  },
);
