import { createHash } from 'node:crypto';
import { XMLParser } from 'fast-xml-parser';

const xml = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: '@',
  parseTagValue: false,
  htmlEntities: true,
  processEntities: { enabled: true, maxTotalExpansions: 1_000_000, maxExpandedLength: 20_000_000 },
  isArray: (name) => ['item', 'entry', 'link', 'author'].includes(name),
});

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };

function clean(value) {
  const text = String(value?.['#text'] ?? value ?? '');
  return text
    .replace(/<[^>]*>/g, ' ')
    .replace(/&(#x?[0-9a-f]+|\w+);/gi, (m, e) => {
      if (e[0] !== '#') return ENTITIES[e.toLowerCase()] ?? m;
      const code = e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : Number(e.slice(1));
      return code <= 0x10ffff ? String.fromCodePoint(code) : m;
    })
    .replace(/\s+/g, ' ')
    .trim();
}

function isoDate(value) {
  const date = new Date(value ?? NaN);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

function toItem({ url, title, source, author, published, excerpt }) {
  return {
    id: createHash('sha1').update(url).digest('hex').slice(0, 12),
    url,
    title: clean(title),
    source,
    author: clean(author) || null,
    published: isoDate(published),
    excerpt: clean(excerpt).slice(0, 1000),
  };
}

export function parseFeed(text, source) {
  const doc = xml.parse(text);
  const entries = doc.rss?.channel?.item ?? doc.feed?.entry;
  if (!entries && !doc.rss && !doc.feed) throw new Error('not a feed');
  return (entries ?? []).flatMap((e) => {
    let body = clean(e.description ?? e.summary ?? e.content);
    // arXiv also re-announces revised papers; only new ones are news.
    if (/^arXiv:\S+ Announce Type: replace/.test(body)) return [];
    body = body.replace(/^arXiv:\S+ Announce Type: \S+ Abstract: /, '');
    const links = e.link ?? [];
    const link = links.find((l) => l?.['@rel'] === 'alternate') ?? links[0];
    const url = String(link?.['@href'] ?? link?.['#text'] ?? link ?? '').trim();
    if (!url || !e.title) return [];
    const author = e['dc:creator'] ?? e.author?.[0]?.name ?? e.author?.[0];
    return [toItem({ url, title: e.title, source, author, published: e.pubDate ?? e.published ?? e.updated, excerpt: body })];
  });
}

export function parseHfPapers(json) {
  return json.map(({ paper }) => toItem({
    url: `https://huggingface.co/papers/${paper.id}`,
    title: paper.title,
    source: 'Hugging Face Papers',
    author: paper.authors?.map((a) => a.name).join(', '),
    published: paper.submittedOnDailyAt ?? paper.publishedAt,
    excerpt: paper.summary,
  }));
}

export function parseHfModels(json) {
  return json.map((m) => toItem({
    url: `https://huggingface.co/${m.id}`,
    title: m.id,
    source: 'Hugging Face Trending',
    author: m.id.includes('/') ? m.id.split('/')[0] : null,
    published: m.createdAt,
    excerpt: `Trending model. Task: ${m.pipeline_tag ?? 'unknown'}. Likes: ${m.likes ?? 0}.`,
  }));
}

export function parseHn(json) {
  return json.hits.map((h) => toItem({
    url: h.url || `https://news.ycombinator.com/item?id=${h.objectID}`,
    title: h.title,
    source: 'Hacker News',
    author: h.author,
    published: h.created_at,
    excerpt: h.story_text || `Hacker News points: ${h.points ?? 0}`,
  }));
}

const feed = (name, url) => ({ name, url, parse: (text) => parseFeed(text, name) });
const api = (name, url, parse) => ({ name, url, parse: (text) => parse(JSON.parse(text)) });

export const SOURCES = [
  feed('OpenAI', 'https://openai.com/news/rss.xml'),
  feed('Google DeepMind', 'https://deepmind.google/blog/rss.xml'),
  feed('Mistral', 'https://mistral.ai/rss.xml'),
  feed('Meta Engineering', 'https://engineering.fb.com/category/ai-research/feed/'),
  api('Hugging Face Papers', 'https://huggingface.co/api/daily_papers', parseHfPapers),
  api('Hugging Face Trending', 'https://huggingface.co/api/models?sort=trendingScore&limit=20', parseHfModels),
  api('Hacker News', 'https://hn.algolia.com/api/v1/search?tags=front_page&hitsPerPage=50', parseHn),
  feed('Simon Willison', 'https://simonwillison.net/atom/everything/'),
  feed('arXiv', 'https://rss.arxiv.org/rss/cs.AI+cs.CL+cs.LG'),
];

export async function fetchAll(fetchImpl = fetch, sources = SOURCES) {
  const results = await Promise.allSettled(sources.map(async (s) => {
    const res = await fetchImpl(s.url, { signal: AbortSignal.timeout(20_000), headers: { 'user-agent': 'ai-radar/1.0' } });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return s.parse(await res.text());
  }));
  const items = [];
  const errors = [];
  results.forEach((r, i) => {
    if (r.status === 'fulfilled') items.push(...r.value);
    else errors.push(`${sources[i].name}: ${r.reason.message}`);
  });
  return { items, errors };
}
