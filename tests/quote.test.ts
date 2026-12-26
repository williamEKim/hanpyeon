import test from 'node:test'; import assert from 'node:assert/strict'; import { load } from './load.ts';
import { findQuotes, type QLine } from '../src/core/quote.ts';
const F = (n: string) => new URL('./fixtures/' + n, import.meta.url).pathname;
test('작은 글씨 인용문은 쪽을 넘어가도 한 덩어리다', async () => {
  const { blocks: b } = await load(F('quotes.pdf')), q = b.filter(x => x.t === 'quote');
  assert.equal(q.length, 15); for (const x of q) assert.ok(x.s.startsWith('성자 엘리아는') && x.s.endsWith('『가족 회고록』'), x.s);
  assert.ok(!b.some(x => x.t === 'note')); assert.ok(!b.some(x => x.t === 'p' && /엘리아|긴장감|회고록/.test(x.s)));
});
test('인용문이 없는 책에는 생기지 않는다', async () => { for (const f of ['cid.pdf', 'notes_plain.pdf', 'notes_link.pdf', 'syn_twocol.pdf', 'syn_indent_char.pdf', 'figures.pdf', 'code.pdf']) assert.ok(!(await load(F(f))).blocks.some(x => x.t === 'quote'), f); });
test('각주, 그림 설명, 목록, 들여 쓰지 않은 작은 글씨는 인용문이 아니다', () => {
  const T = '본문보다 작은 글씨로 적은 문장이며 오른쪽 끝까지 가득 차 있다.', run = (texts: string[], x: number, foot = false, pic = false) => {
    let y = 100; const mk = (s: string, z: number, x: number): QLine => ({ s, x, r: 300, y: y += 18, z, pg: 0, col: 0 }), a = mk('본문이다.', 10, 50); y += 20; const g = texts.map(t => mk(t, 8, x)); y += 20; const ls = foot ? [a, ...g] : [a, ...g, mk('다시 본문이다.', 10, 50)];
    return findQuotes(ls, { body: 10, lead: 18, notes: new Set(foot ? g : []), skip: () => false, left: () => 50, right: () => 300, pic: l => pic && l === g[0] }).size;
  };
  assert.equal(run([T, T, T], 62), 3); assert.equal(run([T, T, T], 50), 0); assert.equal(run([T], 62), 0);
  assert.equal(run(['1) ' + T, T, T], 62, true), 0); assert.equal(run([T, T], 62, true), 0); assert.equal(run(['그림 3. ' + T, T], 62), 0); assert.equal(run([T, '이어지는 설명'], 62, false, true), 0);
  assert.equal(run(['- ' + T, '- ' + T, '- ' + T], 62), 0); assert.equal(run(['12 34 56 78 90 12 34.', '12 34 56 78 90 12 34.'], 62), 0);
});
