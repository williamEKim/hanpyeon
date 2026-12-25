import test from 'node:test'; import assert from 'node:assert/strict'; import { load } from './load.ts'; import { cleanBlocks } from '../src/core/validate.ts'; import { ko } from '../src/i18n/ko.ts'; import { en } from '../src/i18n/en.ts';
const F = (n: string) => new URL('./fixtures/' + n, import.meta.url).pathname;
test('삽화와 표를 앞 문단 바로 뒤에 넣는다', async () => {
  const { blocks: b } = await load(F('figures.pdf')), pics = b.filter(x => x.t === 'img');
  assert.deepEqual(pics.map(p => p.k), ['fig', 'tbl', 'tbl', 'fig', 'fig']);
  for (const [i, x] of b.entries()) if (/^표식\d/.test(x.s)) assert.equal(b[i + 1].t, 'img', x.s);
  assert.ok(!b.some(x => /사과|처리/.test(x.s)), '표 안의 글자가 본문에 남지 않는다'); assert.ok(b.some(x => x.s.includes('return 0')), '코드 상자는 글로 남는다');
  assert.deepEqual(cleanBlocks(JSON.parse(JSON.stringify(b))), JSON.parse(JSON.stringify(b)));
});
test('영어 문구가 한국어와 짝이 맞고 한글이 섞이지 않는다', () => {
  assert.deepEqual(Object.keys(en).sort(), Object.keys(ko).sort());
  const walk = (v: unknown, k: string): void => { if (typeof v === 'string') assert.ok(!/[가-힣]/.test(v), `${k}: ${v}`); else if (typeof v === 'function') walk((v as any)(1, 1, 1), k); else if (v && typeof v === 'object') Object.entries(v).forEach(([q, x]) => walk(x, `${k}.${q}`)); };
  for (const [k, v] of Object.entries(en)) { let x: unknown = v; if (typeof v === 'function') try { x = (v as any)(1, 'x', 'x'); } catch { x = (v as any)('x', 'x', 'x'); } walk(x, k); }
});
