import { canonicalUrl } from './filter.mjs';
import { clean } from './sources.mjs';

const MAX_CHARS = 12_000;
const MAX_BYTES = 3_000_000;

// Item links come from public feeds; never let one point the runner at itself or a private network.
function isPublic(url) {
  try {
    const { protocol, hostname } = new URL(url);
    return /^https?:$/.test(protocol) && hostname.includes('.') && !/^[\d.]+$/.test(hostname)
      && !hostname.startsWith('[') && !/\.(local|internal|localhost)$/.test(hostname);
  } catch { return false; }
}

export function detailUrls({ url, source }) {
  if (!isPublic(url)) return [];
  const paper = canonicalUrl(url)?.match(/^https:\/\/arxiv\.org\/abs\/(.+)$/);
  if (paper) return [`https://arxiv.org/html/${paper[1]}`, `https://arxiv.org/abs/${paper[1]}`];
  if (source === 'Hugging Face Trending') return [`${url}/raw/main/README.md`];
  const repo = source === 'GitHub' && url.match(/^https:\/\/github\.com\/([\w.-]+\/[\w.-]+)$/);
  if (repo) return [`https://raw.githubusercontent.com/${repo[1]}/HEAD/README.md`];
  return [url];
}

export function htmlToText(html) {
  const body = html.replace(/<(script|style|nav|header|footer|svg)\b[\s\S]*?<\/\1>/gi, ' ');
  const main = body.match(/<(article|main)\b[^>]*>([\s\S]*)<\/\1>/i);
  return clean(main ? main[2] : body);
}

export async function fetchDetail(item, fetchImpl = fetch) {
  for (const url of detailUrls(item)) {
    try {
      const res = await fetchImpl(url, { signal: AbortSignal.timeout(20_000), headers: { 'user-agent': 'ai-radar/1.0' } });
      const type = res.headers.get('content-type') ?? '';
      if (!res.ok || !/text|html|xml|markdown/.test(type) || Number(res.headers.get('content-length')) > MAX_BYTES) continue;
      const raw = (await res.text()).slice(0, MAX_BYTES);
      const text = /html/.test(type) ? htmlToText(raw) : raw.trim();
      if (text.length > item.excerpt.length) return text.slice(0, MAX_CHARS);
    } catch (error) {
      console.error(`detail failed: ${url}: ${error.message}`);
    }
  }
  return item.excerpt;
}
