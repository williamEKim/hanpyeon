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
