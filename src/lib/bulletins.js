import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';

export function loadBulletins(dir = 'data') {
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((name) => name.endsWith('.json'))
    .sort()
    .reverse()
    .map((name) => JSON.parse(readFileSync(path.join(dir, name), 'utf8')));
}

export const formatDate = (iso) => new Intl.DateTimeFormat('tr-TR', {
  day: 'numeric', month: 'long', year: 'numeric', weekday: 'long', timeZone: 'UTC',
}).format(new Date(iso));

export function shortAuthors(author) {
  const names = author.split(', ');
  return names.length > 3 ? `${names.slice(0, 3).join(', ')} ve ${names.length - 3} kişi daha` : author;
}
