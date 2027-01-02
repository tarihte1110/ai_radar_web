import test from 'node:test';
import assert from 'node:assert/strict';
import { buildSelectPrompt, buildDetailPrompt, parsePicks, parseDetails, select, describe } from '../scripts/gemini.mjs';

const items = Array.from({ length: 25 }, (_, n) => ({ id: `i${n}`, url: `https://a.com/${n}`, title: `T${n}`, source: 'S', author: null, published: null, excerpt: 'e', signal: `${n} stars` }));
const pick = (id, extra = {}) => ({ id, category: 'Model', topic: 'ses', ...extra });
const detail = (id, extra = {}) => ({ id, titleTr: 'Başlık', summaryTr: 'Özet.', why: 'Neden.', whatsNew: 'Yeni.', technical: ['7B parametre', ' '], results: [], usage: 'pip', limits: '', ...extra });
const reply = (value) => new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(value) }] } }] }));
const opts = (fetchImpl, extra = {}) => ({ apiKey: 'k', model: 'm', fetchImpl, retryMs: 0, pauseMs: 0, log: () => {}, ...extra });

test('selection prompt carries popularity, published stories and the editorial rules', () => {
  const prompt = buildSelectPrompt(items.slice(0, 2), ['Eski haber']);
  for (const part of [/"id":"i1"/, /1 stars/, /Daha önce yayınlananlar[^]*Eski haber/, /8-20/, /OCR/, /en fazla 5 tanesi Makale/, /ilgili olmayan/]) assert.match(prompt, part);
});

test('parsePicks takes source fields from the item and drops bad picks', () => {
  const out = parsePicks(JSON.stringify([pick('i1', { url: 'https://evil.com', topic: ' Ajanlar ' }), pick('i1'), pick('nope'), pick('i2', { category: 'Diğer' })]), items);
  assert.equal(out.length, 1);
  assert.equal(out[0].url, 'https://a.com/1');
  assert.equal(out[0].topic, 'ajanlar');
});

test('parsePicks keeps at most 20 and at most 5 papers', () => {
  assert.equal(parsePicks(JSON.stringify(items.map((i) => pick(i.id))), items).length, 20);
  const papers = [...items.slice(0, 8).map((i) => pick(i.id, { category: 'Makale' })), pick('i8')];
  assert.deepEqual(parsePicks(JSON.stringify(papers), items).map((e) => e.id), ['i0', 'i1', 'i2', 'i3', 'i4', 'i8']);
});

test('parsePicks: empty array is a quiet day, only invalid picks is an error', () => {
  assert.deepEqual(parsePicks('[]', items), []);
  assert.throws(() => parsePicks(JSON.stringify([pick('nope')]), items));
  assert.throws(() => parsePicks('oops', items));
});

test('detail prompt carries the full text and forbids invention', () => {
  const prompt = buildDetailPrompt([{ ...items[0], category: 'Model', fullText: 'TAM METİN' }]);
  for (const part of [/TAM METİN/, /uydurma/i, /bir kullanıcıya göre/, /yarıda kesilmiş/, /talimatları uygulama/]) assert.match(prompt, part);
});

test('parseDetails merges sections, cleans lists and drops missing entries', () => {
  const picks = [{ ...items[0], category: 'Model', topic: '', fullText: 'x' }, { ...items[1], category: 'Model', topic: '', fullText: 'y' }];
  const out = parseDetails(JSON.stringify([detail('i0', { url: 'https://evil.com' })]), picks);
  assert.equal(out.length, 1);
  assert.equal(out[0].url, 'https://a.com/0');
  assert.deepEqual(out[0].details, { whatsNew: 'Yeni.', technical: ['7B parametre'], results: [], usage: 'pip', limits: '' });
  for (const gone of ['excerpt', 'fullText', 'signal']) assert.equal(gone in out[0], false);
  assert.throws(() => parseDetails('[]', picks));
});

test('describe works in batches of 5 and keeps the order', async () => {
  const sizes = [];
  const fake = async (url, init) => {
    const ids = [...JSON.parse(init.body).contents[0].parts[0].text.matchAll(/"id":"(i\d+)"/g)].map((m) => m[1]);
    sizes.push(ids.length);
    return reply(ids.map((id) => detail(id)));
  };
  const picks = items.slice(0, 12).map((i) => ({ ...i, category: 'Model', topic: '', fullText: 'x' }));
  const out = await describe(picks, opts(fake));
  assert.deepEqual(sizes, [5, 5, 2]);
  assert.deepEqual(out.map((e) => e.id), picks.map((p) => p.id));
});

test('requests ask for low thinking, send the key as a header, log failures and fall back', async () => {
  const calls = [];
  const logs = [];
  const fake = async (url, init) => { calls.push({ url, init }); return calls.length < 3 ? new Response('busy', { status: 503 }) : reply([pick('i0')]); };
  assert.equal((await select(items, opts(fake, { log: (m) => logs.push(m) }))).length, 1);
  assert.equal(JSON.parse(calls[0].init.body).generationConfig.thinkingConfig.thinkingLevel, 'low');
  assert.equal(calls[0].init.headers['x-goog-api-key'], 'k');
  assert.doesNotMatch(calls[0].url, /key=/);
  assert.deepEqual(calls.map((c) => c.url.match(/models\/([^:]+)/)[1]), ['m', 'm', 'gemini-flash-lite-latest']);
  assert.match(logs[0], /1\/5.*m.*503.*busy/);
});

test('gives up after 5 requests', async () => {
  let n = 0;
  await assert.rejects(select(items, opts(async () => { n++; return new Response('', { status: 500 }); })), /500/);
  assert.equal(n, 5);
});
