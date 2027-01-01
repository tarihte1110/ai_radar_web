import test from 'node:test';
import assert from 'node:assert/strict';
import { detailUrls, fetchDetail, htmlToText } from '../scripts/details.mjs';
import { parseReleases, parseHfModels, parseGithubRepos } from '../scripts/sources.mjs';

const item = (url, source = 'S') => ({ url, source, excerpt: 'short' });

test('detailUrls points at the richest text for each kind of item', () => {
  assert.deepEqual(detailUrls(item('https://huggingface.co/papers/2612.1')), ['https://arxiv.org/html/2612.1', 'https://arxiv.org/abs/2612.1']);
  assert.deepEqual(detailUrls(item('https://arxiv.org/abs/2612.1')), ['https://arxiv.org/html/2612.1', 'https://arxiv.org/abs/2612.1']);
  assert.deepEqual(detailUrls(item('https://huggingface.co/org/m', 'Hugging Face Trending')), ['https://huggingface.co/org/m/raw/main/README.md']);
  assert.deepEqual(detailUrls(item('https://github.com/o/r', 'GitHub')), ['https://raw.githubusercontent.com/o/r/HEAD/README.md']);
  assert.deepEqual(detailUrls(item('https://a.com/post')), ['https://a.com/post']);
});

test('detailUrls refuses local and non-http addresses', () => {
  for (const url of ['http://localhost/x', 'http://127.0.0.1/x', 'http://[::1]/x', 'http://169.254.169.254/x', 'http://intranet/x', 'file:///etc/passwd']) {
    assert.deepEqual(detailUrls(item(url)), [], url);
  }
});

test('htmlToText keeps the article and drops scripts and navigation', () => {
  const html = '<nav>menu</nav><script>evil()</script><article><h1>Title</h1><p>Body &amp; more</p><style>.a{}</style></article><footer>foot</footer>';
  assert.equal(htmlToText(html), 'Title Body & more');
});

test('fetchDetail tries the next address, caps length, falls back to the excerpt', async () => {
  const seen = [];
  const fake = async (url) => {
    seen.push(url);
    return url.includes('/html/') ? new Response('', { status: 404 }) : new Response(`<main>${'x'.repeat(20000)}</main>`, { headers: { 'content-type': 'text/html' } });
  };
  assert.equal((await fetchDetail(item('https://arxiv.org/abs/1'), fake)).length, 12000);
  assert.equal(seen.length, 2);
  assert.equal(await fetchDetail(item('https://a.com/x'), async () => { throw new Error('down'); }), 'short');
  assert.equal(await fetchDetail(item('https://a.com/x'), async () => new Response('%PDF', { headers: { 'content-type': 'application/pdf' } })), 'short');
});

test('parseReleases names the project and skips pre-releases', () => {
  const entry = (t) => `<entry><title>${t}</title><link rel="alternate" href="https://github.com/o/lib/releases/tag/${t}"/><updated>2027-01-01T00:00:00Z</updated><content type="html">notes</content></entry>`;
  const items = parseReleases(`<feed xmlns="http://www.w3.org/2005/Atom">${['v1.0.0', 'v1.1.0-rc1', 'v2.0.0b1', 'nightly'].map(entry).join('')}</feed>`, 'lib');
  assert.deepEqual(items.map((i) => [i.title, i.source]), [['lib v1.0.0', 'GitHub Release']]);
});

test('popularity is carried as signal, old trending models are dropped', () => {
  const model = (id, createdAt) => ({ id, createdAt, likes: 7, downloads: 9, pipeline_tag: 'text-to-speech' });
  const out = parseHfModels([model('o/new', '2026-12-20T00:00:00Z'), model('o/old', '2025-01-01T00:00:00Z')], new Date('2027-01-01T00:00:00Z'));
  assert.deepEqual(out.map((i) => i.title), ['o/new']);
  assert.equal(out[0].signal, '7 likes, 9 downloads');
  const [repo] = parseGithubRepos({ items: [{ full_name: 'o/r', html_url: 'https://github.com/o/r', owner: { login: 'o' }, created_at: '2026-12-30T00:00:00Z', description: 'd', stargazers_count: 500 }] });
  assert.equal(repo.signal, '500 stars');
  assert.equal(repo.source, 'GitHub');
});
