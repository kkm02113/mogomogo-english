import test from 'node:test';
import assert from 'node:assert/strict';
import { prepareApproval } from '../lib/references/workflow.ts';

test('approval requires rights acknowledgment and teacher-retained text', () => {
  const paragraphs = [
    { ordinal: 0, page: 2, text: 'Students compare evidence before selecting an answer.' },
  ];
  assert.throws(
    () => prepareApproval({ paragraphs, rightsConfirmed: false, questionTypes: ['topic'] }),
    /권한/,
  );
  assert.throws(
    () => prepareApproval({ paragraphs: [], rightsConfirmed: true, questionTypes: ['topic'] }),
    /문단/,
  );
  assert.deepEqual(
    prepareApproval({ paragraphs, rightsConfirmed: true, questionTypes: ['topic'] }),
    {
      paragraphs: [
        { ordinal: 0, page: 2, text: 'Students compare evidence before selecting an answer.' },
      ],
      questionTypes: ['topic'],
    },
  );
});

test('approval rejects excessive or malformed text', () => {
  assert.throws(
    () =>
      prepareApproval({
        paragraphs: [{ ordinal: 0, page: null, text: 'x'.repeat(10001) }],
        rightsConfirmed: true,
        questionTypes: [],
      }),
    /10,000/,
  );
  assert.throws(
    () =>
      prepareApproval({
        paragraphs: [{ ordinal: 0, page: null, text: 'valid paragraph' }],
        rightsConfirmed: true,
        questionTypes: ['unknown'],
      }),
    /유형/,
  );
});
