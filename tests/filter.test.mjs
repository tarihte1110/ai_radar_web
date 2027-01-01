import test from 'node:test';
import assert from 'node:assert/strict';
import { canonicalUrl, candidates } from '../scripts/filter.mjs';

const now = new Date('2027-01-03T00:00:00Z');
const item = (url, extra = {}) => ({ url, source: 'S', published: '2027-01-02T00:00:00.000Z', ...extra });

test('canonicalUrl rejects non-http and junk', () => {
  assert.equal(canonicalUrl('javascript:alert(1)'), null);
  assert.equal(canonicalUrl('not a url'), null);
});

test('canonicalUrl strips tracking, hash, trailing slash', () => {
  assert.equal(canonicalUrl('https://a.com/x/?utm_source=z&id=1#h'), 'https://a.com/x?id=1');
});

test('canonicalUrl unifies arXiv paper links', () => {
  const urls = ['https://arxiv.org/abs/2612.1v2', 'http://arxiv.org/pdf/2612.1', 'https://huggingface.co/papers/2612.1'];
  assert.equal(new Set(urls.map(canonicalUrl)).size, 1);
});

test('new GitHub repos are exempt from the 48h rule', () => {
  assert.equal(candidates([item('https://github.com/o/r', { source: 'GitHub', published: '2026-12-25T00:00:00.000Z' })], new Set(), now).length, 1);
});

test('candidates drops seen, duplicate, invalid and old items', () => {
  const items = [
    item('https://a.com/seen'),
    item('https://a.com/new'),
    item('https://a.com/new/'),
    item('javascript:1'),
    item('https://a.com/old', { published: '2026-12-31T00:00:00.000Z' }),
    item('https://a.com/undated', { published: null }),
    item('https://huggingface.co/o/m', { source: 'Hugging Face Trending', published: '2026-11-01T00:00:00.000Z' }),
  ];
  const out = candidates(items, new Set(['https://a.com/seen']), now);
  assert.deepEqual(out.map((i) => i.url), ['https://a.com/new', 'https://huggingface.co/o/m']);
});

test('candidates cap takes sources in turn', () => {
  const items = [
    ...Array.from({ length: 200 }, (_, n) => item(`https://a.com/${n}`, { source: 'arXiv' })),
    item('https://o.com/1', { source: 'OpenAI' }),
    item('https://o.com/2', { source: 'OpenAI' }),
  ];
  const out = candidates(items, new Set(), now, 10);
  assert.equal(out.length, 10);
  assert.equal(out.filter((i) => i.source === 'OpenAI').length, 2);
});
