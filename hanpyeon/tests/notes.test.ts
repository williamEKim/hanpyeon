import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs';
import { load } from './load.ts'; import { noteBody } from '../src/core/notes.ts'; import { mapper } from '../src/core/remap.ts'; import { cleanBlocks } from '../src/core/validate.ts';
const F = (n: string) => new URL('./fixtures/' + n, import.meta.url).pathname;
for (const n of ['notes_link', 'notes_plain']) test(`${n}: 주석 번호를 떼어 내고 책 끝 주석과 잇는다`, async () => {
  const d = await load(F(n + '.pdf')), by = new Map(d.blocks.map(b => [b.s.replace(/\s/g, ''), b])); let refs = 0;
  for (const [, body, notes] of JSON.parse(readFileSync(F(n + '.json'), 'utf8'))) { const N = new Map<number, string>(notes);
    for (const [p, rf] of body) { const b = by.get(p.replace(/\s/g, '')); assert.ok(b, p); if (!rf.length) continue; // 같은 문장이 또 있을 수 있어 번호로 확인
      const x = d.blocks.find(q => q.r?.some(r => r.l === `${rf[0][1]})`)); assert.ok(x, `번호 ${rf[0][1]}`); const r = x.r!.find(r => r.l === `${rf[0][1]})`)!; assert.equal(x.s.replace(/\s/g, ''), p.replace(/\s/g, '')); assert.equal(x.s.slice(0, r.a), p.slice(0, rf[0][0])); assert.ok(r.n !== undefined);
      assert.equal(noteBody(d.blocks.slice(r.n, r.m).map(b => b.s).join(' '), true).replace(/\s/g, ''), N.get(rf[0][1])!.replace(/\s/g, '')); refs++; } }
  assert.ok(refs > 20); assert.deepEqual(cleanBlocks(JSON.parse(JSON.stringify(d.blocks))), d.blocks.map(b => JSON.parse(JSON.stringify(b))));
});
test('다시 분석해도 읽던 문장을 찾는다', async () => { const d = await load(F('notes_link.pdf')); const old = d.blocks.flatMap(b => b.s.length > 60 ? [{ ...b, s: b.s.slice(0, 40) }, { ...b, s: b.s.slice(40) }] : [b]), m = mapper(old, d.blocks); let ok = 0, n = 0; old.forEach((o, i) => { if (o.s.length < 25 || o.t !== 'p') return; n++; const k = m(i, 0); if (d.blocks[k.b].s.includes(o.s.trim().slice(0, 14))) ok++; }); assert.ok(ok / n > 0.97, `${ok}/${n}`); });
