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
const CUE = /^["“]?(다음\s?날|이튿날|며칠|몇\s?(시간|달|년|주|분)|그날\s?(밤|저녁|아침|오후|새벽)|그로부터|얼마\s?(뒤|후|지나지)|한편[,\s]|잠시\s?(뒤|후)|(한|두|세|네|다섯|\d+)\s?(시간|달|년|주|주일|일|분)\s?(뒤|후|이 지)|The (next|following) (day|morning|night|evening|week|month|year)|That (night|evening|morning|afternoon)|(A few|Several|Some|Two|Three|Four|Five|Six|\d+) (minutes|hours|days|weeks|months|years) (later|passed)|(An hour|A week|A month|A year) later|Later that|Meanwhile|At (dawn|dusk|noon|midnight)\b)/;
const LINK = /^(그러나|하지만|그런데|그래서|그리고|그러자|그러니|따라서|즉[,\s]|또한|But|And|So|Then|Because|However|Therefore|Thus|Still|Yet)[\s,]/, CLOSED = /[.!?。…]["”’'」』)\]]*$/, TALK = /^["“「『]/;
/** 블록 i 앞에서 끊을 때의 어색함. 0이면 책이 스스로 나눈 자리다 */
export function cutCost(bs: Block[], i: number): number {
  const p = bs[i - 1], c = bs[i]; if (!p) return 0;
  if (p.t === 'h' || c.t === 'note' || c.t === 'break') return 5;
  if (p.t === 'break' || c.t === 'h') return 0;
  if (c.sc) return [0, 0.45, 0.1, 0][c.sc] ?? 0;
  if (p.t === 'quote') return 2; if (c.t === 'img') return 1.6;
  let v = 0.8; if (c.t === 'code' || p.t === 'code') v += 0.3;
  if (p.t === 'p' && !CLOSED.test(p.s)) v += 0.8;
  if (TALK.test(c.s)) v += /["”」』]$/.test(p.s) ? 0.5 : 0.2; else if (LINK.test(c.s)) v += 0.3; else if (CUE.test(c.s)) v -= 0.4;
  return v;
}
/** 긴 구간을 나눈다. 길이가 목표에서 벗어난 정도와 끊는 자리의 어색함을 더한 값이 가장 작은 조합을 고른다. 끊을 곳이 마땅치 않으면 길게 둔다 */
function chop(bs: Block[], s: number, e: number, target: number): number[] {
  const n = e - s, pos = [0]; for (let i = s; i < e; i++) pos.push(pos.at(-1)! + len(bs[i])); if (pos[n] < target * 1.2) return [s];
  const best = new Array<number>(n + 1).fill(Infinity), from = new Array<number>(n + 1).fill(0); best[0] = 0;
  for (let i = 0; i < n; i++) for (let j = i + 1; j <= n; j++) {
    const r = (pos[j] - pos[i]) / target; if (r > 3.2 && j > i + 1) break;
    const v = best[i] + 2 * Math.log(Math.max(r, 0.02)) ** 2 + (j < n ? cutCost(bs, s + j) : 0); if (v < best[j]) { best[j] = v; from[j] = i; }
  }
  const cuts: number[] = []; for (let j = n; j > 0; j = from[j]) cuts.unshift(s + from[j]); return cuts;
}
/** 영어는 같은 시간에 읽는 글자 수가 많으므로 회차 길이도 그만큼 늘린다 */
export const unit = (lang?: string) => lang === 'en' ? 2.4 : 1;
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
  return { method, used, target, depth, episodes: build(blocks, marks, target), rev: 2 };
}

/** 본문을 다시 읽은 뒤에도 지금 회차 구성을 그대로 옮긴다 */
export function movePlan(p: Plan, bs: Block[], at: (i: number) => number): Plan {
  const eps: Episode[] = []; for (const [k, e] of p.episodes.entries()) { const start = k ? at(e.start) : 0; if (start < bs.length && (!k || start > eps.at(-1)!.start)) eps.push({ ...e, start }); }
  return { ...p, episodes: eps.map((e, i) => { const end = eps[i + 1]?.start ?? bs.length; return { ...e, end, chars: count(bs, e.start, end) }; }) };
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
