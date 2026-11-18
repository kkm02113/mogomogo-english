import test from 'node:test';
import assert from 'node:assert/strict';
import { authenticatedUser, safeNextPath } from '../lib/auth.ts';

test('missing and expired sessions are rejected', async () => {
  for (const result of [
    { data: { user: null }, error: null },
    { data: { user: null }, error: new Error('expired') },
  ]) {
    await assert.rejects(
      authenticatedUser({ auth: { getUser: async () => result } } as never),
      /로그인/,
    );
  }
});

test('a verified user ID is taken from Supabase, not request input', async () => {
  const client = {
    auth: {
      getUser: async () => ({
        data: { user: { id: 'owner-a', email: 'a@example.com' } },
        error: null,
      }),
    },
  };
  assert.equal((await authenticatedUser(client as never)).id, 'owner-a');
});

test('post-login navigation stays on this origin', () => {
  assert.equal(safeNextPath('/?view=saved'), '/?view=saved');
  for (const value of ['https://bad.example/', '//bad.example/', '/\\bad', 'javascript:alert(1)']) {
    assert.equal(safeNextPath(value), '/');
  }
});

test('post-login navigation rejects ASCII control characters', () => {
  assert.equal(safeNextPath('/exams/\tlesson'), '/');
  assert.equal(safeNextPath('/exams/\u0000lesson'), '/');
});
