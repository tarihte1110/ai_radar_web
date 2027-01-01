import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { SOURCES, fetchAll } from './sources.mjs';
import { candidates, canonicalUrl } from './filter.mjs';
import { select, describe } from './gemini.mjs';
import { fetchDetail } from './details.mjs';

const istanbulDate = (now) => now.toLocaleDateString('en-CA', { timeZone: 'Europe/Istanbul' });

async function history(dataDir, today) {
  const names = (await readdir(dataDir)).filter((n) => n.endsWith('.json') && n !== `${today}.json`).sort();
  return Promise.all(names.map(async (n) => JSON.parse(await readFile(path.join(dataDir, n), 'utf8'))));
}

export async function run({ dataDir = 'data', now = new Date(), sources = SOURCES, fetchImpl = fetch, apiKey, model, retryMs, pauseMs }) {
  await mkdir(dataDir, { recursive: true });
  const date = istanbulDate(now);
  const { items, errors } = await fetchAll(fetchImpl, sources);
  for (const error of errors) console.error(`source failed: ${error}`);
  if (errors.length === sources.length) throw new Error('all sources failed');
  const past = await history(dataDir, date);
  const seen = new Set(past.flatMap((b) => b.items.map((i) => canonicalUrl(i.url))));
  const picked = candidates(items, seen, now, undefined, past.at(-1)?.generatedAt);
  if (!picked.length) return null;
  const published = past.slice(-3).flatMap((b) => b.items.map((i) => i.title));
  const options = { apiKey, model, fetchImpl, retryMs };
  const chosen = await select(picked, { ...options, published });
  if (!chosen.length) return null;
  const withText = await Promise.all(chosen.map(async (item) => ({ ...item, fullText: await fetchDetail(item, fetchImpl) })));
  const entries = await describe(withText, { ...options, pauseMs });
  const file = path.join(dataDir, `${date}.json`);
  await writeFile(file, JSON.stringify({ date, generatedAt: now.toISOString(), items: entries, errors }, null, 2));
  return file;
}

if (import.meta.main) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) throw new Error('GEMINI_API_KEY is not set');
  const file = await run({ apiKey, model: process.env.GEMINI_MODEL || 'gemini-flash-latest' });
  console.log(file ? `wrote ${file}` : 'no new items');
}
