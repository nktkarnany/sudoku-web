// Guards the offline file list in sw.js against drifting from the real files.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';

const root = new URL('../', import.meta.url);
const read = p => readFileSync(new URL(p, root), 'utf8');
const sw = read('sw.js');
const html = read('index.html');
const css = read('style.css');
const files = JSON.parse(sw.match(/const FILES = (\[[\s\S]*?\]);/)[1]);
const version = sw.match(/const VERSION = '(\d+)'/)[1];
const toPath = f => f.replace(/^\.\//, '').replace(/\?.*$/, '') || 'index.html';

test('every offline file exists', () => {
  for (const f of files) assert.ok(existsSync(new URL(toPath(f), root)), `${f} is missing`);
});

test('every local file the page loads is saved for offline', () => {
  const refs = [...html.matchAll(/(?:href|src)="([^"#:]+)"/g)].map(m => m[1]);
  assert.ok(refs.length > 3);
  for (const r of refs) assert.ok(files.includes('./' + r), `${r} is not in sw.js FILES`);
  for (const [, f] of css.matchAll(/url\('([^']+)'\)/g)) assert.ok(files.includes('./' + f), `${f} is not in sw.js FILES`);
});

test('modules imported by main.js are saved for offline', () => {
  for (const [, f] of read('js/main.js').matchAll(/from '\.\/([^']+)'/g)) assert.ok(files.includes('./js/' + f), f);
  for (const [, f] of read('js/game.js').matchAll(/from '\.\.\/([^']+)'/g)) assert.ok(files.includes('./' + f), f);
});

test('sw.js VERSION matches the ?v= links in index.html', () => {
  const vs = [...html.matchAll(/\?v=(\d+)/g)].map(m => m[1]);
  assert.ok(vs.length >= 2);
  for (const v of vs) assert.equal(v, version);
});
