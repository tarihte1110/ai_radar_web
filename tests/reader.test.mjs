import test from 'node:test';
import assert from 'node:assert/strict';
import { tryCommand, createStore } from '../src/lib/reader.js';

const hf = (url) => ({ source: 'Hugging Face Trending', url });

test('tryCommand is built only from a Hugging Face model URL', () => {
  assert.equal(tryCommand(hf('https://huggingface.co/org/Model-1.5_b')), 'hf download org/Model-1.5_b');
  assert.equal(tryCommand(hf('https://huggingface.co/org/m;rm')), null);
  assert.equal(tryCommand(hf('https://evil.com/org/m')), null);
  assert.equal(tryCommand({ source: 'arXiv', url: 'https://huggingface.co/org/m' }), null);
});

test('createStore keeps values and survives broken storage', () => {
  const data = {};
  const storage = { getItem: (k) => data[k] ?? null, setItem: (k, v) => { data[k] = v; } };
  const s = createStore(storage, 'k');
  assert.equal(s.toggle('a', { t: 1 }), true);
  assert.deepEqual(createStore(storage, 'k').entries(), [['a', { t: 1 }]]);
  assert.equal(s.toggle('a'), false);
  assert.equal(createStore(storage, 'k').has('a'), false);

  data.k = '{broken';
  assert.equal(createStore(storage, 'k').has('a'), false);
  const full = createStore({ getItem: () => null, setItem: () => { throw new Error('quota'); } }, 'k');
  full.set('a', 1);
  assert.equal(full.has('a'), true);
});

