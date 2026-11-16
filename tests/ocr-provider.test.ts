import test from 'node:test';
import assert from 'node:assert/strict';
import { transcribeImage } from '../lib/references/ocr.ts';

test('OCR unwraps text and retains image and routing settings', async () => {
  let body!: {
    provider: { data_collection: string };
    messages: { content: [unknown, { image_url: { url: string } }] }[];
  };
  const text = await transcribeImage(new Uint8Array([1, 2]), 'image/png', {
    key: 'fake',
    model: 'test/model',
    fetchImpl: async (_url, init) => {
      body = JSON.parse(String(init?.body));
      return Response.json({
        choices: [{ message: { content: JSON.stringify({ text: ' synthetic text ' }) } }],
      });
    },
  });
  assert.equal(text, 'synthetic text');
  assert.equal(body.provider.data_collection, 'deny');
  assert.match(body.messages[0].content[1].image_url.url, /^data:image\/png;base64,/);
});
