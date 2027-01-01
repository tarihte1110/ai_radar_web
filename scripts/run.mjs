import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { SOURCES, fetchAll } from './sources.mjs';
import { candidates, canonicalUrl } from './filter.mjs';
import { summarize } from './gemini.mjs';

const istanbulDate = (now) => now.toLocaleDateString('en-CA', { timeZone: 'Europe/Istanbul' });

async function seenUrls(dataDir, today) {
  const seen = new Set();
  for (const name of await readdir(dataDir)) {
    if (!name.endsWith('.json') || name === `${today}.json`) continue;
    const { items } = JSON.parse(await readFile(path.join(dataDir, name), 'utf8'));
    for (const item of items) seen.add(canonicalUrl(item.url));
  }
  return seen;
}

export async function run({ dataDir = 'data', now = new Date(), sources = SOURCES, fetchImpl = fetch, apiKey, model, retryMs }) {
  await mkdir(dataDir, { recursive: true });
  const date = istanbulDate(now);
  const { items, errors } = await fetchAll(fetchImpl, sources);
  for (const error of errors) console.error(`source failed: ${error}`);
  if (errors.length === sources.length) throw new Error('all sources failed');
  const picked = candidates(items, await seenUrls(dataDir, date), now);
  if (!picked.length) return null;
  const entries = await summarize(picked, { apiKey, model, fetchImpl, retryMs });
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
