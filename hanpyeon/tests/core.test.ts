import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs';
import { load } from './load.ts'; import { makePlan, mergeUp, parseLlm, prompts, splitAt } from '../src/core/split.ts';
const F = (n: string) => new URL('./fixtures/' + n, import.meta.url).pathname;
const covers = (p: any, n: number) => { assert.equal(p.episodes[0].start, 0); assert.equal(p.episodes.at(-1).end, n); p.episodes.forEach((e: any, i: number) => { assert.ok(e.end > e.start); if (i) assert.equal(e.start, p.episodes[i - 1].end); }); };
for (const n of ['syn_indent_char', 'syn_twocol']) test(`${n}: 문단이 원문 그대로 복원된다`, async () => {
  const d = await load(F(n + '.pdf')), got = new Set(d.blocks.map(b => b.s)); for (const [t, ps] of JSON.parse(readFileSync(F(n + '.json'), 'utf8'))) for (const s of [t, ...ps]) assert.ok(got.has(s), s);
  const p = makePlan(d, 'auto', 5000); assert.equal(p.episodes.length, 6); covers(p, d.blocks.length);
  for (const t of [1500, 3000, 15000]) for (const m of ['auto', 'headings', 'length'] as const) covers(makePlan(d, m, t), d.blocks.length);
  const s = splitAt(p, d.blocks, 1, p.episodes[1].start + 5, 'x'); assert.equal(s.episodes.length, 7); covers(s, d.blocks.length); covers(mergeUp(s, d.blocks, 2), d.blocks.length);
  const h = d.blocks.findIndex(b => b.s.startsWith('제2장') && b.t === 'h'), l = makePlan(d, 'llm', 99999, 0, parseLlm(`{"starts":[{"b":${h},"t":"둘"},{"b":99999,"t":"없음"}]}`, d.blocks)); covers(l, d.blocks.length); assert.equal(l.episodes.at(-1)!.title, '둘');
  assert.throws(() => parseLlm('죄송합니다', d.blocks)); for (const q of prompts('책', d.blocks, 2000)) assert.ok(q.length < 2600);
});
test('글꼴이 없는 PDF도 읽고, 장 제목을 쪽번호로 착각하지 않는다', async () => { const d = await load(F('cid.pdf')); assert.equal(makePlan(d, 'auto', 5000).episodes.length, 6); });
