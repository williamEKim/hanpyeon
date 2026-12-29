import test from 'node:test'; import assert from 'node:assert/strict'; import { load } from './load.ts';
import { cutCost, makePlan, movePlan, unit } from '../src/core/split.ts'; import { starter } from '../src/core/remap.ts'; import { importText } from '../src/core/others.ts'; import type { Block } from '../src/core/types.ts';
const F = (n: string) => new URL('./fixtures/' + n, import.meta.url).pathname, P = (s: string, x: Partial<Block> = {}): Block => ({ t: 'p', s, ...x });
const long = (n: number) => Array.from({ length: n }, (_, i) => P(`${i}번째 문단이다. 조용한 밤이 천천히 깊어 갔다. 그는 오래 걸었다.`));
test('빈 줄과 장식 그림으로 나뉜 장면을 찾고, 장면이 아닌 곳은 표시하지 않는다', async () => {
  const { blocks: b } = await load(F('scenes.pdf')), at = b.flatMap((x, i) => x.sc || b[i - 1]?.t === 'break' ? [i] : []);
  assert.ok(at.length >= 14, String(at.length)); for (const i of at) assert.ok(/^장면시작/.test(b[i].s), b[i].s); assert.equal(b.filter(x => /장면시작/.test(x.s)).length, 18);
  for (const e of makePlan({ blocks: b, outline: [] }, 'auto', 3000).episodes) assert.ok(/^(제\d장|장면시작)/.test(b[e.start].s), b[e.start].s);
});
test('장면 경계를 길이보다 우선하고, 대화 중간에서 끊지 않는다', () => {
  const a = long(260); a[90].sc = 3; const starts = makePlan({ blocks: a, outline: [] }, 'length', 5000).episodes.map(e => e.start); assert.ok(starts.includes(90), starts.join());
  const d = Array.from({ length: 400 }, (_, i) => i % 40 === 0 ? P('그날 밤 두 사람은 다시 만났다. 비가 그친 뒤였다.') : P('“그 이야기는 이제 그만하자고 했잖아.”')); for (const e of makePlan({ blocks: d, outline: [] }, 'length', 3000).episodes) assert.equal(e.start % 40, 0);
  assert.ok(cutCost([P('“가자.”'), P('“어디로?”')], 1) > cutCost([P('그는 떠났다.'), P('마을은 조용했다.')], 1)); assert.ok(cutCost([P('그는 떠났다.'), P('다음 날 아침이 밝았다.')], 1) < cutCost([P('그는 떠났다.'), P('마을은 조용했다.')], 1));
});
test('빈틈없이 덮고, 아주 긴 문단이 있어도 멈추지 않는다', () => { for (const b of [[P('가'.repeat(90000)), ...long(3), P('나'.repeat(40000))], long(1), [P('제목', { t: 'h', lv: 1 })]]) { const e = makePlan({ blocks: b, outline: [] }, 'auto', 5000).episodes; assert.equal(e[0].start, 0); assert.equal(e.at(-1)!.end, b.length); e.forEach((x, i) => i && assert.equal(x.start, e[i - 1].end)); } });
test('다시 분석해도 회차 구성을 그대로 옮긴다', () => {
  const o: Block[] = [P('제1장', { t: 'h', pg: 0 }), P('“네.”', { pg: 0 }), P('첫 문단이다. 길게 이어지는 문장이다.', { pg: 0 }), P('“네.”', { pg: 1 }), P('둘째 문단이다. 역시 길게 이어진다.', { pg: 1 }), P('제2장', { t: 'h', pg: 1 }), P('셋째 문단이다. 마지막으로 이어진다.', { pg: 1 })];
  const n = [...o.slice(0, 3), P('* * *', { t: 'break', pg: 1 }), ...o.slice(3)], at = starter(o, n); assert.deepEqual([3, 5, 7].map(at), [4, 6, 8]);
  const p = movePlan({ method: 'manual', used: 'manual', target: 5000, depth: 0, episodes: [{ title: '하나', start: 0, end: 3, chars: 0 }, { title: '둘', start: 3, end: 5, chars: 0 }, { title: '셋', start: 5, end: 7, chars: 0 }] }, n, at); assert.deepEqual(p.episodes.map(e => [e.title, e.start, e.end]), [['하나', 0, 4], ['둘', 4, 6], ['셋', 6, 8]]);
});
test('TXT의 두 줄 띄우기를 장면으로 본다', () => { const t = Array.from({ length: 60 }, (_, i) => `문단 ${i}이다.${i === 29 ? '\n\n\n\n' : '\n\n'}`).join(''), b = importText(new TextEncoder().encode(t).buffer as ArrayBuffer, 'x').blocks; assert.deepEqual(b.flatMap((x, i) => x.sc ? [i] : []), [30]); assert.equal(unit('en') > 2, true); });
