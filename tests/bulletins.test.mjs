import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { loadBulletins, formatDate, shortAuthors } from '../src/lib/bulletins.js';
import { isStale } from '../src/lib/stale.js';

test('loadBulletins is newest first, empty for a missing folder', () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'radar-'));
  for (const date of ['2026-12-31', '2027-01-02', '2027-01-01']) writeFileSync(path.join(dir, `${date}.json`), JSON.stringify({ date }));
  assert.deepEqual(loadBulletins(dir).map((b) => b.date), ['2027-01-02', '2027-01-01', '2026-12-31']);
  assert.deepEqual(loadBulletins(path.join(dir, 'none')), []);
});

test('isStale after 36 hours', () => {
  const at = '2027-01-01T00:00:00.000Z';
  assert.equal(isStale(at, Date.parse(at) + 35 * 3600e3), false);
  assert.equal(isStale(at, Date.parse(at) + 37 * 3600e3), true);
});

test('formatDate and shortAuthors', () => {
  assert.equal(formatDate('2027-01-01'), '1 Ocak 2027 Cuma');
  assert.equal(shortAuthors('A, B, C'), 'A, B, C');
  assert.equal(shortAuthors('A, B, C, D, E'), 'A, B, C ve 2 kişi daha');
});
