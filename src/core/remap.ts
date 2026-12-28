import type { Block } from './types.ts';
const flat = (s: string) => s.replace(/\d{1,4}\)/g, '').replace(/[^\p{L}]/gu, '');
/** 옛 본문의 위치 → 새 본문의 위치. 같은 쪽 근처에서 그 문장이 들어 있는 블록을 찾는다 */
export function mapper(old: Block[], next: Block[]) {
  const text = next.map(b => flat(b.s)), ratio = next.length / (old.length || 1), byPage = new Map<number, number>(); next.forEach((b, i) => { if (b.pg !== undefined && !byPage.has(b.pg)) byPage.set(b.pg, i); });
  return (i: number, f: number): { b: number; f: number } => {
    const o = old[Math.min(i, old.length - 1)], pg = o.pg, near = pg !== undefined ? byPage.get(pg) ?? Math.round(i * ratio) : Math.round(i * ratio), s = flat(o.s), at = Math.min(Math.floor(s.length * f), Math.max(0, s.length - 14)), key = s.slice(at, at + 14);
    const lo = Math.max(0, near - 80), hi = Math.min(next.length, near + 400); let best = -1;
    if (key.length >= 4) for (let k = lo; k < hi; k++) { const b = next[k]; if (pg !== undefined && b.pg !== undefined && Math.abs(b.pg - pg) > 1) continue; if (text[k].includes(key) && (best < 0 || Math.abs((b.pg ?? 0) - (pg ?? 0)) < Math.abs((next[best].pg ?? 0) - (pg ?? 0)))) best = k; }
    if (best < 0) return { b: Math.min(next.length - 1, Math.max(0, near)), f: 0 };
    return { b: best, f: f && text[best].length ? Math.min(1, text[best].indexOf(key) / text[best].length) : 0 };
  };
}

/** 회차의 시작처럼 블록 맨 앞을 옮길 때. 제목이나 짧은 대사는 글자가 적으므로 같은 쪽의 똑같은 줄을 먼저 찾고, 앞뒤 줄까지 비교한다 */
export function starter(old: Block[], next: Block[], map = mapper(old, next)) {
  const same = new Map<string, number[]>(); next.forEach((b, i) => { if (b.s) (same.get(b.s) || same.set(b.s, []).get(b.s)!).push(i); }); const ratio = next.length / (old.length || 1);
  return (i: number): number => {
    if (i >= old.length) return next.length; if (i <= 0) return 0; const o = old[i];
    const c = (same.get(o.s) || []).filter(k => o.pg === undefined || next[k].pg === undefined || Math.abs(next[k].pg! - o.pg) <= 1);
    if (c.length) { const hit = (k: number) => (old[i + 1] && next[k + 1]?.s === old[i + 1].s ? 2 : 0) + (next[k - 1]?.s === old[i - 1].s ? 1 : 0) + (next[k].t === o.t ? 0.5 : 0) - Math.abs(k - i * ratio) / next.length; return c.reduce((a, b) => hit(b) > hit(a) ? b : a); }
    return map(i, 0).b;
  };
}
