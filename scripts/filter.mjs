const HOUR = 3600 * 1000;

export function canonicalUrl(url) {
  let u;
  try { u = new URL(url); } catch { return null; }
  if (u.protocol !== 'http:' && u.protocol !== 'https:') return null;
  const paper = (u.hostname === 'arxiv.org' && u.pathname.match(/^\/(?:abs|pdf)\/(.+?)(?:v\d+)?(?:\.pdf)?$/))
    || (u.hostname === 'huggingface.co' && u.pathname.match(/^\/papers\/(.+?)\/?$/));
  if (paper) return `https://arxiv.org/abs/${paper[1]}`;
  for (const key of [...u.searchParams.keys()]) if (key.startsWith('utm_')) u.searchParams.delete(key);
  u.hash = '';
  u.pathname = u.pathname.replace(/\/+$/, '') || '/';
  return u.href;
}

export function candidates(items, seen, now, cap = 200, since = null) {
  // 48h normally; after an outage reach back to the last bulletin, at most 7 days.
  const oldest = Math.max(now - 168 * HOUR, Math.min(now - 48 * HOUR, since ? Date.parse(since) : Infinity));
  const taken = new Set(seen);
  const queues = new Map();
  for (const item of items) {
    const key = canonicalUrl(item.url);
    if (!key || taken.has(key)) continue;
    // Trending models and rising repos are news because they trend now; `seen` stops repeats.
    const fresh = item.source === 'Hugging Face Trending' || item.source === 'GitHub'
      || (item.published && Date.parse(item.published) >= oldest);
    if (!fresh) continue;
    taken.add(key);
    if (!queues.has(item.source)) queues.set(item.source, []);
    queues.get(item.source).push(item);
  }
  // shortcut: one item per source per round in feed order; rank by popularity if good arXiv papers get cut.
  const out = [];
  for (let i = 0; out.length < cap && [...queues.values()].some((q) => i < q.length); i++) {
    for (const q of queues.values()) if (i < q.length && out.length < cap) out.push(q[i]);
  }
  return out;
}
