import assert from 'node:assert/strict';
import { test } from 'node:test';

test('cualquier actualización elimina únicamente el registro local anterior', async t => {
  const previous = [
    ['pdedaloActivation', { key: 'synthetic', instanceId: 'synthetic-instance' }],
    ['theme', 'dark'],
    ['unrelated', { keep: true }]
  ];
  const values = new Map();
  const reset = () => {
    values.clear();
    for (const [key, value] of previous) values.set(key, value);
  };
  let installed;
  t.mock.method(globalThis, 'fetch', () => assert.fail('La migración debe ser local'));
  globalThis.chrome = {
    runtime: {
      getURL: name => `chrome-extension://synthetic/${name}`,
      onInstalled: { addListener(listener) { installed = listener; } },
      onConnect: { addListener() {} },
      onMessage: { addListener() {} }
    },
    storage: { local: { async remove(key) { values.delete(key); } } }
  };
  try {
    await import('../js/handoff.js');
    reset();
    await installed({ reason: 'install' });
    assert.deepEqual([...values], previous);
    for (const previousVersion of ['0.1.0', '0.2.0', '0.2.1']) {
      reset();
      await installed({ reason: 'update', previousVersion });
      await installed({ reason: 'update', previousVersion });
      assert.deepEqual([...values], [['theme', 'dark'], ['unrelated', { keep: true }]], previousVersion);
    }
  } finally {
    delete globalThis.chrome;
  }
});
