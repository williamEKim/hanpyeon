import type { Block, Doc, Episode, Mark, Method, Plan } from './types.ts';
import { T } from '../i18n/index.ts';
import { headingLevel, norm } from './headings.ts';

export const len = (b: Block) => b.t === 'break' ? 0 : b.s.length;
const count = (bs: Block[], s: number, e: number) => { let n = 0; for (let i = s; i < e; i++) n += len(bs[i]); return n; };

export function headingMarks(blocks: Block[]): Mark[] {
  return blocks.flatMap((b, i) => b.t === 'h' ? [{ b: i, title: b.s, lv: b.lv || 2 }] : []);
}
function tidy(marks: Mark[], n: number): Mark[] {
  const m = new Map<number, Mark>();
  for (const k of marks) if (Number.isInteger(k.b) && k.b >= 0 && k.b < n) { const p = m.get(k.b); if (!p) m.set(k.b, k); else if (p.title !== k.title) m.set(k.b, { ...p, title: `${p.title} · ${k.title}`.slice(0, 80) }); }
  return [...m.values()].sort((a, b) => a.b - b.b);
}
/** 회차로 쓰기 알맞은 목차 단계: 가장 얕으면서, 구간이 지나치게 길지 않은 단계 */
function pickDepth(blocks: Block[], marks: Mark[], target: number): number {
  const lvs = [...new Set(marks.map(m => m.lv))].sort((a, b) => a - b); let ok = lvs[0] ?? 1;
  for (const d of lvs) {
    const u = marks.filter(m => m.lv <= d); if (u.length < 2) continue;
    const ls = u.map((m, i) => count(blocks, m.b, u[i + 1]?.b ?? blocks.length)).filter(x => x > target * 0.15).sort((a, b) => a - b);
    if (!ls.length) continue; ok = d; if (ls[ls.length >> 1] < target * 4) break;
  }
  return ok;
}
/** 긴 구간을 목표 길이에 가깝게, 장면 전환·소제목·문단 경계에서 자른다. */
function chop(bs: Block[], s: number, e: number, target: number): number[] {
  const total = count(bs, s, e), n = Math.round(total / target); if (n < 2) return [s];
  const step = total / n, cuts = [s]; const pos: number[] = []; let a = 0;
  for (let i = s; i < e; i++) { pos.push(a); a += len(bs[i]); }
  for (let k = 1; k < n; k++) {
    const want = step * k; let best = -1, bs0 = Infinity;
    for (let i = s + 1; i < e; i++) {
      if (i <= cuts.at(-1)! + 1) continue;
      const d = Math.abs(pos[i - s] - want); if (d > step * 0.45) continue;
      const p = bs[i - 1], c = bs[i];
      let cost = d;
      if (p.t === 'break') cost -= step * 0.3; else if (c.t === 'h') cost -= step * 0.35;
      if (p.t === 'h' || c.t === 'note' || c.t === 'break' || c.t === 'img') cost += step; else if (p.t === 'quote') cost += step * 0.5; else if (c.t === 'code' || p.t === 'code') cost += step * 0.1;
      if (/^["“「『]/.test(c.s) && /["”」』]$/.test(p.s)) cost += step * 0.08; // 대화 한가운데는 피한다
      if (cost < bs0) { bs0 = cost; best = i; }
    }
    if (best > 0) cuts.push(best);
  }
  return cuts;
}
export function build(blocks: Block[], marks: Mark[], target: number): Episode[] {
  const n = blocks.length; if (!n) return [];
  let secs = tidy(marks, n).map(m => ({ s: m.b, title: m.title, front: false, lv: m.lv }));
  if (!secs.length) secs = [{ s: 0, title: '', front: false, lv: 1 }]; else if (secs[0].s > 0) secs.unshift({ s: 0, title: T.front, front: true, lv: 0 });
  const out: { s: number; e: number; title: string; front: boolean }[] = []; let carry: { s: number; title: string } | null = null;
  const top = Math.min(...marks.map(m => m.lv));
  secs.forEach((x, i) => {
    const e = secs[i + 1]?.s ?? n; let s = x.s, title = x.title;
    if (carry) { s = carry.s; if (headingLevel(carry.title) === 1 && carry.title !== title) title = `${carry.title} · ${title}`; carry = null; }
    const bodyLen = blocks.slice(x.s, e).reduce((k, b) => k + (b.t === 'h' ? 0 : b.t === 'img' ? 150 : len(b)), 0);
    if (!x.front && bodyLen < Math.min(120, target * 0.05) && i < secs.length - 1) { carry = { s, title }; return; } // "제1부"처럼 본문 없는 제목은 다음 장에 붙인다
    if (x.front && bodyLen < 30) { carry = null; secs[i + 1] && (secs[i + 1].s = 0); return; }
    const last = out.at(-1);
    if (last && !last.front && x.lv > top && s === x.s && bodyLen < target * 0.15) { last.e = e; return; } // 아주 짧은 하위 절은 앞 회차에 합친다
    out.push({ s, e, title: title.slice(0, 80), front: x.front });
  });
  const eps: Episode[] = [];
  for (const o of out) {
    const cuts = chop(blocks, o.s, o.e, target);
    cuts.forEach((c, i) => { const end = cuts[i + 1] ?? o.e; eps.push({ title: cuts.length > 1 ? (o.title ? `${o.title} (${i + 1}/${cuts.length})` : '') : o.title, start: c, end, chars: count(blocks, c, end) }); });
  }
  if (eps.every(e => !e.title)) eps.forEach((e, i) => e.title = T.epN(i + 1));
  if (eps.length) eps[0].start = 0;
  return eps;
}
export function makePlan(doc: Pick<Doc, 'blocks' | 'outline'>, method: Method, target: number, depth = 0, llm?: Mark[]): Plan {
  const { blocks } = doc, heads = headingMarks(blocks);
  const usable = (m: Mark[]) => new Set(m.map(x => x.b)).size >= 2;
  let used: Plan['used'] = method === 'auto' ? (usable(doc.outline) ? 'outline' : usable(heads) ? 'headings' : 'length') : method;
  if (method === 'auto' && used === 'outline') { // 책갈피가 책 일부만 덮거나 너무 성기면 제목 감지를 쓴다
    const strong = heads.filter(h => headingLevel(h.title)); if (strong.length >= 4 && new Set(doc.outline.map(m => m.b)).size * 3 < strong.length) used = 'headings';
  }
  let marks = used === 'outline' ? doc.outline : used === 'headings' ? heads : used === 'llm' ? llm || [] : [];
  if (used !== 'llm' && marks.length) { const d = depth || pickDepth(blocks, marks, target); marks = marks.filter(m => m.lv <= d); }
  return { method, used, target, depth, episodes: build(blocks, marks, target) };
}

/* ---- 직접 편집: 항상 전체를 빈틈없이 덮는다 ---- */
const fix = (p: Plan, bs: Block[], eps: Episode[]): Plan => ({ ...p, method: 'manual', used: 'manual', episodes: eps.map((e, i) => { const start = i ? e.start : 0, end = eps[i + 1]?.start ?? bs.length; return { ...e, start, end, chars: count(bs, start, end) }; }) });
export const mergeUp = (p: Plan, bs: Block[], i: number) => i < 1 ? p : fix(p, bs, p.episodes.filter((_, k) => k !== i));
export const rename = (p: Plan, bs: Block[], i: number, title: string) => fix(p, bs, p.episodes.map((e, k) => k === i ? { ...e, title } : e));
export function splitAt(p: Plan, bs: Block[], i: number, b: number, title: string): Plan {
  const e = p.episodes[i]; if (!e || b <= e.start || b >= e.end) return p;
  const eps = [...p.episodes]; eps.splice(i + 1, 0, { title, start: b, end: e.end, chars: 0 }); return fix(p, bs, eps);
}

/* ---- LLM 연동: 제목 후보만 보내고 번호만 돌려받는다 ---- */
export function candidates(bs: Block[]): number[] {
  const out: number[] = [];
  bs.forEach((b, i) => {
    if (b.t === 'toc' || b.t === 'note' || b.t === 'break' || b.t === 'img' || b.t === 'code' || b.t === 'quote') return;
    const p = bs[i - 1];
    if (b.t === 'h' || (b.s.length <= 40 && !/[.!?…,"”’]$/.test(b.s) && !/^["“‘]/.test(b.s)) || p?.t === 'break') out.push(i);
  });
  return out;
}
export function prompts(title: string, bs: Block[], budget: number): string[] {
  const rows = candidates(bs).map(i => { const b = bs[i], nx = bs[i + 1]?.s || ''; return `[${i}] ${b.pg !== undefined ? `${T.pPage(b.pg + 1)} ` : ''}${b.t === 'h' ? `${T.pBig} ` : ''}"${b.s.slice(0, 50)}" → ${nx.slice(0, 24)}`; });
  const parts: string[][] = [[]]; let n = 0;
  for (const r of rows) { if (n + r.length > budget && parts.at(-1)!.length) { parts.push([]); n = 0; } parts.at(-1)!.push(r); n += r.length + 1; }
  return parts.map((p, k) => `${T.pHead(title, parts.length > 1 ? ` (${k + 1}/${parts.length})` : '')}\n\n${p.join('\n')}`);
}
export function parseLlm(text: string, bs: Block[]): Mark[] {
  const marks: Mark[] = []; const re = /\{[^{}]*?"b"\s*:\s*"?(\d+)"?[^{}]*\}/g; let m;
  while ((m = re.exec(text))) {
    const b = +m[1]; if (b >= bs.length || bs[b].t === 'toc' || bs[b].t === 'note') continue;
    let t = ''; try { t = String(JSON.parse(m[0]).t || ''); } catch { t = m[0].match(/"t"\s*:\s*"([^"]*)"/)?.[1] || ''; }
    marks.push({ b, title: (t || bs[b].s).trim().slice(0, 60), lv: 1 });
  }
  if (!marks.length) throw new Error(T.aiNone);
  return tidy(marks, bs.length);
}
export { norm };
