import test from 'node:test';
import assert from 'node:assert/strict';
import { parseFeed, parseHfPapers, parseHfModels, parseHn, fetchAll } from '../scripts/sources.mjs';

const rss = (item) => `<rss version="2.0" xmlns:dc="http://purl.org/dc/elements/1.1/"><channel><item>${item}</item></channel></rss>`;

test('parseFeed rss', () => {
  const [i] = parseFeed(rss('<title>T</title><link>https://a.com/x</link><dc:creator>Ann</dc:creator><pubDate>Fri, 01 Jan 2027 10:00:00 GMT</pubDate><description>d</description>'), 'S');
  assert.equal(i.url, 'https://a.com/x');
  assert.equal(i.title, 'T');
  assert.equal(i.author, 'Ann');
  assert.equal(i.published, '2027-01-01T10:00:00.000Z');
  assert.equal(i.source, 'S');
  assert.match(i.id, /^[0-9a-f]{12}$/);
});

test('parseFeed atom', () => {
  const [i] = parseFeed('<feed xmlns="http://www.w3.org/2005/Atom"><entry><title>T</title><link rel="alternate" href="https://a.com/y"/><author><name>Bo</name></author><updated>2027-01-01T00:00:00Z</updated><summary type="html">s</summary></entry></feed>', 'S');
  assert.equal(i.url, 'https://a.com/y');
  assert.equal(i.author, 'Bo');
});

test('parseFeed undated', () => {
  const [i] = parseFeed(rss('<title>T</title><link>https://a.com/x</link><pubDate>nonsense</pubDate>'), 'S');
  assert.equal(i.published, null);
});

test('parseFeed html is stripped', () => {
  const [i] = parseFeed(rss('<title>A &amp; B</title><link>https://a.com/x</link><description><![CDATA[<p>Hi <b>there</b> &amp; bye</p>]]></description>'), 'S');
  assert.equal(i.title, 'A & B');
  assert.equal(i.excerpt, 'Hi there & bye');
});

test('parseFeed skips arXiv replacements and strips the announce prefix', () => {
  const xml = '<rss version="2.0"><channel><item><title>Old</title><link>https://arxiv.org/abs/1</link><description>arXiv:1v2 Announce Type: replace\nAbstract: x</description></item><item><title>New</title><link>https://arxiv.org/abs/2</link><description>arXiv:2v1 Announce Type: new\nAbstract: fresh</description></item></channel></rss>';
  const items = parseFeed(xml, 'arXiv');
  assert.deepEqual(items.map((i) => [i.title, i.excerpt]), [['New', 'fresh']]);
});

test('parseHfPapers, parseHfModels, parseHn', () => {
  const [p] = parseHfPapers([{ paper: { id: '2612.1', title: 'P', summary: 's', authors: [{ name: 'A' }, { name: 'B' }], submittedOnDailyAt: '2027-01-01T00:00:00Z', publishedAt: '2026-12-01T00:00:00Z' } }]);
  assert.equal(p.url, 'https://huggingface.co/papers/2612.1');
  assert.equal(p.author, 'A, B');
  assert.equal(p.published, '2027-01-01T00:00:00.000Z');
  const [m] = parseHfModels([{ id: 'org/m', createdAt: '2026-12-17T00:00:00Z', pipeline_tag: 'asr', likes: 5 }]);
  assert.equal(m.url, 'https://huggingface.co/org/m');
  assert.equal(m.title, 'org/m');
  assert.equal(m.author, 'org');
  const [h, ask] = parseHn({ hits: [{ title: 'H', url: 'https://h.com', author: 'u', created_at: '2027-01-01T00:00:00Z', points: 10 }, { title: 'Ask', objectID: '7', author: 'u', created_at: '2027-01-01T00:00:00Z' }] });
  assert.equal(h.url, 'https://h.com');
  assert.equal(ask.url, 'https://news.ycombinator.com/item?id=7');
});

test('fetchAll keeps going when one source fails', async () => {
  const sources = [
    { name: 'ok', url: 'u1', parse: (t) => [{ id: t }] },
    { name: 'bad', url: 'u2', parse: () => [] },
  ];
  const fakeFetch = async (url) => new Response(url === 'u1' ? 'x' : '', { status: url === 'u1' ? 200 : 500 });
  const { items, errors } = await fetchAll(fakeFetch, sources);
  assert.deepEqual(items, [{ id: 'x' }]);
  assert.equal(errors.length, 1);
  assert.match(errors[0], /bad.*500/);
});

test('excerpt keeps up to 1000 characters', () => {
  const [i] = parseFeed(rss(`<title>T</title><link>https://a.com/x</link><description>${'a'.repeat(1500)}</description>`), 'S');
  assert.equal(i.excerpt.length, 1000);
});
