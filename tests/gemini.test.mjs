import test from 'node:test';
import assert from 'node:assert/strict';
import { buildPrompt, parsePicks, summarize } from '../scripts/gemini.mjs';

const items = Array.from({ length: 25 }, (_, n) => ({ id: `i${n}`, url: `https://a.com/${n}`, title: `T${n}`, source: 'S', author: null, published: null, excerpt: 'e' }));
const pick = (id, extra = {}) => ({ id, category: 'Model', titleTr: 'Başlık', summaryTr: 'Özet.', why: 'Neden.', ...extra });
const reply = (picks) => JSON.stringify(picks);
const ok = (picks) => new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: reply(picks) }] } }] }));
const opts = (fetchImpl) => ({ apiKey: 'k', model: 'm', fetchImpl, retryMs: 0 });
const five = [0, 1, 2, 3, 4].map((n) => pick(`i${n}`));

test('buildPrompt carries candidate ids and text', () => {
  const prompt = buildPrompt(items.slice(0, 2));
  assert.match(prompt, /"id":"i1"/);
  assert.match(prompt, /T1/);
});

test('parsePicks takes url and title from the item, never the model', () => {
  const [e] = parsePicks(reply([pick('i1', { url: 'https://evil.com', title: 'x' }), ...five]), items);
  assert.equal(e.url, 'https://a.com/1');
  assert.equal(e.title, 'T1');
  assert.equal(e.titleTr, 'Başlık');
  assert.equal('excerpt' in e, false);
});

test('parsePicks drops unknown, repeated and malformed picks', () => {
  const bad = [pick('nope'), pick('i0'), pick('i5', { category: 'Diğer' }), pick('i6', { titleTr: ' ' })];
  assert.deepEqual(parsePicks(reply([...five, ...bad]), items).map((e) => e.id), ['i0', 'i1', 'i2', 'i3', 'i4']);
});

test('parsePicks keeps at most 15', () => {
  assert.equal(parsePicks(reply(items.map((i) => pick(i.id))), items).length, 15);
});

test('parsePicks throws on non-JSON or only invalid picks', () => {
  assert.throws(() => parsePicks('oops', items));
  assert.throws(() => parsePicks(reply([pick('nope')]), items));
});

test('summarize retries after 429 and sends the key as a header', async () => {
  const calls = [];
  const fake = async (url, init) => { calls.push({ url, init }); return calls.length === 1 ? new Response('', { status: 429 }) : ok(five); };
  assert.equal((await summarize(items, opts(fake))).length, 5);
  assert.equal(calls.length, 2);
  assert.equal(calls[0].init.headers['x-goog-api-key'], 'k');
  assert.doesNotMatch(calls[0].url, /key=/);
});

test('summarize gives up after 3 requests', async () => {
  let n = 0;
  await assert.rejects(summarize(items, opts(async () => { n++; return new Response('', { status: 500 }); })), /500/);
  assert.equal(n, 3);
});

test('prompt forbids padding, off-topic picks and guessing from thin text', () => {
  const prompt = buildPrompt(items.slice(0, 2));
  assert.match(prompt, /daha az/);
  assert.match(prompt, /ilgili olmayan/);
  assert.match(prompt, /tek cümle/);
});

test('prompt lists already published stories', () => {
  assert.match(buildPrompt(items.slice(0, 2), ['Eski haber']), /Daha önce yayınlananlar[^]*Eski haber/);
});

test('a quiet day may give few picks or none', () => {
  assert.equal(parsePicks(reply(five.slice(0, 1)), items).length, 1);
  assert.deepEqual(parsePicks('[]', items), []);
});

test('summarize asks for low thinking, logs failures and falls back to the lite model last', async () => {
  const calls = [];
  const logs = [];
  const fake = async (url, init) => { calls.push({ url, body: JSON.parse(init.body) }); return calls.length < 3 ? new Response('busy', { status: 503 }) : ok(five); };
  assert.equal((await summarize(items, { ...opts(fake), log: (m) => logs.push(m) })).length, 5);
  assert.equal(calls[0].body.generationConfig.thinkingConfig.thinkingLevel, 'low');
  assert.deepEqual(calls.map((c) => c.url.match(/models\/([^:]+)/)[1]), ['m', 'm', 'gemini-flash-lite-latest']);
  assert.equal(logs.length, 2);
  assert.match(logs[0], /1\/3.*m.*503.*busy/);
});

test('prompt forbids generalising one post and completing cut text, and limits papers', () => {
  const prompt = buildPrompt(items.slice(0, 2));
  assert.match(prompt, /bir kullanıcıya göre/);
  assert.match(prompt, /yarıda kesilmiş/);
  assert.match(prompt, /en fazla 5 tanesi Makale/);
});

test('parsePicks keeps only the first 5 papers', () => {
  const picks = [...items.slice(0, 8).map((i) => pick(i.id, { category: 'Makale' })), pick('i8')];
  assert.deepEqual(parsePicks(reply(picks), items).map((e) => e.id), ['i0', 'i1', 'i2', 'i3', 'i4', 'i8']);
});
