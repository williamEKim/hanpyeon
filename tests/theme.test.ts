import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs';
const read = (p: string) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
test('시스템 바 색과 앱 바탕색이 같다', () => { const m = JSON.parse(read('public/manifest.webmanifest')), bg = /--bg:(#\w+)/.exec(read('src/style.css'))![1]; assert.deepEqual([m.theme_color, m.background_color, /theme-color" content="(#\w+)/.exec(read('index.html'))![1]], [bg, bg, bg]); });
