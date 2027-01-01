import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { run } from '../scripts/run.mjs';

const now = new Date('2027-01-02T04:00:00Z');
const dir = () => mkdtempSync(path.join(tmpdir(), 'radar-'));
const items = [0, 1].map((n) => ({ id: `i${n}`, url: `https://a.com/${n}`, title: `T${n}`, source: 'S', author: null, published: '2027-01-02T00:00:00.000Z', excerpt: 'e' }));
const sources = (list = items) => [{ name: 'S', url: 'src', parse: () => list }];

function fake({ sourceStatus = 200, geminiStatus = 200 } = {}) {
  const calls = { gemini: 0 };
  const fetchImpl = async (url, init) => {
    if (url === 'src') return new Response('', { status: sourceStatus });
    if (!url.includes('generativelanguage')) return new Response('', { status: 404 });
    calls.gemini++;
    const ids = [...JSON.parse(init.body).contents[0].parts[0].text.matchAll(/\{"id":"(\w+)"/g)].map((m) => m[1]);
    const picks = ids.map((id) => ({ id, category: 'Model', titleTr: 'B', summaryTr: 'Ö', why: 'N' }));
    return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(picks) }] } }] }), { status: geminiStatus });
  };
  return { calls, fetchImpl };
}
const go = (dataDir, extra = {}) => run({ dataDir, now, sources: sources(), apiKey: 'k', model: 'm', retryMs: 0, pauseMs: 0, fetchImpl: fake().fetchImpl, ...extra });
const read = (file) => JSON.parse(readFileSync(file, 'utf8'));

test('file is named by the Istanbul date', async () => {
  const file = await go(dir(), { now: new Date('2027-01-01T22:00:00Z'), sources: sources(items.map((i) => ({ ...i, published: '2027-01-01T20:00:00.000Z' }))) });
  assert.equal(path.basename(file), '2027-01-02.json');
  assert.equal(read(file).date, '2027-01-02');
  assert.equal(read(file).items.length, 2);
  assert.ok(read(file).items[0].details);
});

test('no candidates: nothing written, Gemini not called', async () => {
  const d = dir();
  const { calls, fetchImpl } = fake();
  assert.equal(await go(d, { sources: sources([]), fetchImpl }), null);
  assert.deepEqual(readdirSync(d), []);
  assert.equal(calls.gemini, 0);
});

test('second run on the same day keeps the items', async () => {
  const d = dir();
  await go(d);
  assert.equal(read(await go(d)).items.length, 2);
});

test('items in an earlier bulletin do not repeat', async () => {
  const d = dir();
  writeFileSync(path.join(d, '2027-01-01.json'), JSON.stringify({ items: [{ url: 'https://a.com/0' }] }));
  assert.deepEqual(read(await go(d)).items.map((i) => i.url), ['https://a.com/1']);
});

test('all sources failing or Gemini failing throws and writes nothing', async () => {
  for (const opts of [{ sourceStatus: 500 }, { geminiStatus: 500 }]) {
    const d = dir();
    await assert.rejects(go(d, { fetchImpl: fake(opts).fetchImpl }));
    assert.deepEqual(readdirSync(d), []);
  }
});

test('after an outage the window reaches back to the last bulletin, at most 7 days', async () => {
  const d = dir();
  writeFileSync(path.join(d, '2026-12-28.json'), JSON.stringify({ generatedAt: '2026-12-28T04:00:00.000Z', items: [] }));
  const dated = (n, published) => ({ ...items[0], id: `i${n}`, url: `https://a.com/${n}`, published });
  const list = [dated(0, '2026-12-29T00:00:00.000Z'), dated(1, '2026-12-27T00:00:00.000Z')];
  assert.deepEqual(read(await go(d, { sources: sources(list) })).items.map((i) => i.url), ['https://a.com/0']);

  const old = dir();
  writeFileSync(path.join(old, '2026-12-01.json'), JSON.stringify({ generatedAt: '2026-12-01T04:00:00.000Z', items: [] }));
  assert.equal(await go(old, { sources: sources([dated(2, '2026-12-20T00:00:00.000Z')]) }), null);
});

test('recent titles go to the prompt, and an empty pick list writes nothing', async () => {
  const d = dir();
  writeFileSync(path.join(d, '2027-01-01.json'), JSON.stringify({ generatedAt: '2027-01-01T04:00:00.000Z', items: [{ url: 'https://b.com/x', title: 'Dünkü haber' }] }));
  let prompt;
  const fetchImpl = async (url, init) => {
    if (url === 'src') return new Response('');
    prompt = JSON.parse(init.body).contents[0].parts[0].text;
    return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: '[]' }] } }] }));
  };
  assert.equal(await go(d, { fetchImpl }), null);
  assert.match(prompt, /Dünkü haber/);
  assert.deepEqual(readdirSync(d), ['2027-01-01.json']);
});
