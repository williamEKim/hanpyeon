import type { Block, Doc, Mark, Ref } from './types.ts';
import { bare, LABEL, linkNotes } from './notes.ts';
import { learn } from './wrap.ts';
import { dropRepeated, findFigures, markOrnaments, type Box, type Fig } from './figures.ts';
import { findQuotes, type QLine, type Quote } from './quote.ts';
import { codeFrames, codey, findCode, monoFonts, monoShare, type Frame } from './code.ts';
import { headingLevel, isBreak, isTocTitle, norm, TOC_LINE } from './headings.ts';

interface Run { s: string; x: number; y: number; w: number; z: number; sp: boolean; k?: string; gap?: number; f?: string }
export interface Line { s: string; x: number; r: number; y: number; z: number; pg: number; col: number; trail: boolean; full?: boolean; refs?: Ref[]; lead?: string; key?: string; rs?: Run[]; c?: [number, number][] }
interface Metric { left: number; right: number }

const CJK = /[\u3000-\u9fff\uac00-\ud7af\uf900-\ufaff\uff00-\uffef]/;
const END = /[.!?…。！？][)\]"”’'」』>]*$/;
const TALK = /^["“‘「『〈<]|^[-–—]\s/;
const median = (a: number[]) => a.length ? [...a].sort((x, y) => x - y)[a.length >> 1] : 0;
const pct = (a: number[], p: number) => a.length ? [...a].sort((x, y) => x - y)[Math.min(a.length - 1, Math.floor(a.length * p))] : 0;

/** 글자 조각 → 줄. 2단 편집이면 왼쪽 단을 먼저 읽는다. */
export function pageLines(runs: Run[], width: number, pg: number, mono?: Map<string, number>): Line[] {
  const rows: { y: number; z: number; r: Run[] }[] = [];
  const zc = new Map<number, number>(); for (const r of runs) { const k = Math.round(r.z * 2) / 2; zc.set(k, (zc.get(k) || 0) + r.s.length); }
  const zt = [...zc].sort((a, b) => b[1] - a[1])[0] || [10, 0], base = Math.max(...[...zc].filter(([z, n]) => n >= zt[1] * 0.25 && z < zt[0] * 1.6).map(x => x[0]), zt[0]); // 코드가 많은 쪽에서도 본문 크기를 기준으로 삼는다
  const put = (r: Run) => {
    let hit;
    for (let i = rows.length - 1; i >= 0 && i > rows.length - 5; i--)
      {
        // 옆 단의 줄처럼 멀리 떨어진 글은 높이가 거의 같을 때만 같은 줄로 본다. 크기가 다른 옆 단에 줄이 끌려가지 않는다
        const w = rows[i], dy = Math.abs(w.y - r.y), far = Math.min(...w.r.map(q => Math.max(q.x - (r.x + r.w), r.x - (q.x + q.w)))) > 1.5 * Math.max(w.z, r.z);
        if (dy < 0.5 * Math.max(w.z, r.z) && (!far || dy < 0.25 * Math.min(w.z, r.z))) { hit = w; break; }
      }
    if (hit) { hit.r.push(r); if (r.z > hit.z) { hit.z = r.z; hit.y = r.y; } }
    else rows.push({ y: r.y, z: r.z, r: [r] });
  };
  // 큰 글자로 줄을 먼저 만들고, 위·아래 첨자처럼 작은 글자는 옆에 붙은 줄에 넣는다
  const sorted = [...runs].sort((a, b) => a.y - b.y), small: Run[] = []; for (const r of sorted) r.z < base * 0.85 ? small.push(r) : put(r);
  const alone: Run[] = [];
  for (const r of small) {
    let best, bd = Infinity;
    for (const w of rows) { const up = w.y - r.y; if (up > w.z * 0.8 || up < -w.z * 0.35) continue; const gap = Math.min(...w.r.map(q => Math.max(q.x - (r.x + r.w), r.x - (q.x + q.w), 0))); if (gap < w.z * 1.2 && gap + Math.abs(up) * 0.3 < bd) { bd = gap + Math.abs(up) * 0.3; best = w; } }
    best ? best.r.push(r) : alone.push(r);
  }
  const main = rows.splice(0); for (const r of alone) put(r);
  // 멀리 떨어진 작은 글자는 자기들끼리 줄을 만든 다음, 높이가 같은 줄이 있으면 통째로 합친다. 줄 번호와 코드가 갈라지지 않는다
  for (const a of rows.splice(0)) { const w = main.find(m => Math.abs(m.y - a.y) < m.z * 0.2); w ? w.r.push(...a.r) : rows.push(a); } rows.push(...main); rows.sort((a, b) => a.y - b.y);
  type Seg = { r: Run[]; x: number; e: number; y: number };
  const segRows: Seg[][] = rows.map(row => {
    const out: Seg[] = [];
    for (const r of row.r.sort((a, b) => a.x - b.x)) {
      const p = out.at(-1);
      if (p && r.x - p.e < 0.9 * row.z) { p.r.push(r); p.e = Math.max(p.e, r.x + r.w); }
      else out.push({ r: [r], x: r.x, e: r.x + r.w, y: r.y });
    }
    return out;
  });
  // 단 사이 빈 세로 띠 찾기
  const all = segRows.flat(); let gut = 0, best = Infinity;
  if (all.length >= 16) for (let x = width * 0.38; x <= width * 0.62; x += width * 0.005) {
    let c = 0, l = 0, r = 0;
    for (const s of all) s.e <= x ? l++ : s.x >= x ? r++ : c++;
    const wideL = all.filter(s => s.e <= x && s.e - s.x > width * 0.2).length, wideR = all.filter(s => s.x >= x && s.e - s.x > width * 0.2).length;
    if (c <= all.length * 0.15 && Math.min(l, r) >= all.length * 0.2 && Math.min(wideL, wideR) >= 5 && c < best) { best = c; gut = x; }
  }
  const mk = (rs: Run[], col: number): Line => {
    rs.sort((a, b) => a.x - b.x);
    const zs = new Map<number, number>(); for (const r of rs) { const k = Math.round(r.z * 2) / 2; zs.set(k, (zs.get(k) || 0) + r.s.length); }
    const z = [...zs].sort((a, b) => b[1] - a[1] || b[0] - a[0])[0][0], y = rs.find(r => Math.abs(r.z - z) < 0.6)?.y ?? rs[0].y;
    const clean = (t: string) => t.replace(/[\u0000-\u0008\u000b-\u001f\u200b\ufeff]/g, '').replace(/[ \t\u00a0\u3000]+/g, ' ');
    let s = '', lead = '', key: string | undefined; const refs: Ref[] = [], code: [number, number][] = [];
    // 여러 조각으로 나뉜 첨자("1" + "0)")를 하나로 묶는다
    const isUp = (r: Run) => r.z < z * 0.86 && y - r.y > z * 0.1;
    const inner = rs.some(r => /\S \S/.test(r.s)), wide = Math.max(0, ...rs.map(r => r.sp && r.gap || 0));
    for (let i = 0; i < rs.length; i++) {
      const r = rs[i], p = rs[i - 1];
      if (s && p && !/\s$/.test(s) && !/^\s/.test(r.s)) {
        const g = p.sp ? p.gap || 0 : (r.x - (p.x + p.w)) / Math.min(p.z, r.z), near = isUp(r) && r.x - (p.x + p.w) < z * 0.35, A = s.at(-1)!, B = r.s[0];
        // 양쪽 맞춤으로 벌어진 자간이나 한글·숫자 사이의 자동 간격은 띄어쓰기가 아니다. 같은 줄의 넓은 간격과 비교해 정한다
        const mixed = /[가-힣]/.test(A) !== /[가-힣]/.test(B) && /[가-힣A-Za-z0-9]/.test(A) && /[가-힣A-Za-z0-9]/.test(B);
        const fake = p.sp && g > 0 && (g < 0.16 && (wide >= g * 2 || inner && g < 0.12) || mixed && g < 0.32 && (wide >= g * 1.4 || /\d/.test(A) && /[년월일시분초개명원만억조천백세차회번호층살대권장쪽위부]/.test(B)) || g < 0.4 && (/[,.!?)\]」』”’%]/.test(B) && /[가-힣A-Za-z0-9]/.test(A) || /[(\[「『“‘]/.test(A)));
        // 글꼴이 바뀌는 자리(문장 속 코드, 기울임)의 좁은 띄어쓰기. 양쪽 맞춤으로 줄어든 영어 간격은 0.1 가까이 내려간다
        const turn = p.f !== r.f && (/[A-Za-z0-9.,;:)]/.test(A) && /[A-Za-z0-9(]/.test(B) || !!mono && mono.has(p.f!) !== mono.has(r.f!) && /[\w\]).,;:/$~-]/.test(A) && /[\w([/$~.-]/.test(B) && !/^[.\-](\W|$)/.test(r.s)) && !isUp(r) && !isUp(p) && (p.sp || (r.x - (p.x + p.w)) / Math.min(p.z, r.z) > 0.08);
        if (!near && (turn || !fake && (p.sp || g > 0.19))) s += ' ';
      }
      let e = i, t = r.s; if (isUp(r) || r.k) while (rs[e + 1] && isUp(rs[e + 1]) === isUp(r) && rs[e + 1].k === r.k && rs[e + 1].x - (rs[e].x + rs[e].w) < z * 0.15 && t.length < 8) t += rs[++e].s;
      const l = clean(t).trim(), up = isUp(r), power = up && !r.k && /[0-9]$|(^|[^A-Za-z])(m|cm|mm|km|kg|s)$/.test(s);
      if (LABEL.test(l) && !power && (up || r.k && /^[\[(].*[\])]$|\)$/.test(l))) {
        if (!s.trim()) { if (!lead) { lead = l; key = r.k; } else lead += l; if (!up) s = l; } // 줄 맨 앞: 주석 목록의 번호인지 본문인지는 나중에 정한다
        else refs.push({ a: s.trimEnd().length, l, k: r.k, pg });
        i = e; continue;
      }
      s += clean(r.s); if (!s.trim()) s = '';
      else if (/^ /.test(s)) s = s.trimStart();
      s = s.replace(/ {2,}/g, ' ');
      if (mono?.has(r.f!)) { const t = clean(r.s).trim(), b = s.trimEnd().length, a = b - t.length; if (t && a >= 0) { const q = code.at(-1); if (q && a - q[1] <= 1 && !/[^ ]/.test(s.slice(q[1], a))) q[1] = b; else code.push([a, b]); } }
      if (!key && i === 0) key = r.k;
    }
    // ¹²³처럼 글자 자체가 위첨자인 경우
    if (/[¹²³⁰⁴-⁹]/.test(s)) { const S = '⁰¹²³⁴⁵⁶⁷⁸⁹'; let o = ''; const extra: Ref[] = []; for (let i = 0; i < s.length;) { const m = s.slice(i).match(/^[¹²³⁰⁴-⁹]+[)⁾]?/); if (m && o && !/[0-9]$|(^|[^A-Za-z])(m|cm|mm|km)$/.test(o)) { extra.push({ a: o.length, l: [...m[0]].map(c => S.includes(c) ? S.indexOf(c) : ')').join(''), pg }); i += m[0].length; } else o += s[i++]; }
      if (extra.length) { if (!refs.length) s = o; else { extra.length = 0; } refs.push(...extra); } }
    const last = rs.at(-1)!, out: Line = { s: s.trim(), x: rs[0].x, r: Math.max(...rs.map(r => r.x + r.w)), y, z, pg, col, trail: last.sp || /\s$/.test(last.s) };
    if (refs.length) out.refs = refs; if (lead) out.lead = lead; if (key) out.key = key; out.rs = rs; if (code.length && code.every(([a, b]) => b <= out.s.length)) out.c = code;
    if (lead && !out.s) { out.s = lead; out.lead = undefined; }
    return out;
  };
  if (!gut) return segRows.map(r => mk(r.flatMap(s => s.r), 0)).filter(l => l.s);
  const out: Line[] = []; let L: Line[] = [], R: Line[] = [];
  const flush = () => { out.push(...L, ...R); L = []; R = []; };
  // 길게 튀어나온 코드가 옆 단의 글과 붙어 한 덩어리가 된 경우: 글자 크기나 글꼴이 바뀌는 단 경계에서 다시 나눈다
  const part = (g: Seg): Seg[] => {
    if (!(g.x < gut && g.e > gut) || !mono?.size) return [g]; let at = -1;
    for (let i = 1; i < g.r.length; i++) { const p = g.r[i - 1], r = g.r[i], d = r.x - p.x - p.w; if (d > 0.3 * Math.min(p.z, r.z) && Math.abs(p.x + p.w - gut) < width * 0.06 && r.x > gut - width * 0.02 && mono.has(p.f!) !== mono.has(r.f!) && Math.abs(p.z - r.z) > 0.12 * r.z) at = i; }
    if (at < 0) return [g]; const L = g.r.slice(0, at), R = g.r.slice(at), e = Math.max(...L.map(r => r.x + r.w)); return [{ r: L, x: g.x, e: Math.min(e, gut), y: g.y }, { r: R, x: Math.max(R[0].x, gut), e: g.e, y: R[0].y }];
  };
  for (const row0 of segRows) {
    const row = row0.flatMap(part);
    if (row.some(s => s.x < gut && s.e > gut)) { flush(); const l = mk(row.flatMap(s => s.r), 0); l.full = true; out.push(l); continue; }
    const l = row.filter(s => s.e <= gut).flatMap(s => s.r), r = row.filter(s => s.x >= gut).flatMap(s => s.r);
    if (l.length) L.push(mk(l, 1)); if (r.length) R.push(mk(r, 2));
  }
  flush(); return out.filter(l => l.s);
}

/** 반복되는 머리말·꼬리말·쪽번호를 지운다. 장 제목("제1장", "제2장")은 지우지 않도록 쪽번호와 연동된 숫자만 센다. */
const BLANK = /^[\[(]?(this page (is |has been )?(intentionally )?left blank( intentionally)?|이 (쪽|페이지)는 (의도적으로|일부러) (비워|비어).{0,8})[.\])]*$/i;
export function stripFurniture(pages: Line[][], heights: number[], mono: Map<string, number> = new Map()): { pages: Line[][]; offset: number | null } {
  pages = pages.map(p => p.length < 4 ? p.filter(l => !BLANK.test(l.s)) : p);
  const edge = (p: Line[], i: number) => {
    const s = [...p].sort((a, b) => a.y - b.y), h = heights[i];
    return [...new Set([...s.slice(0, 2).filter(l => l.y < h * 0.16), ...s.slice(-2).filter(l => l.y > h * 0.84)])];
  };
  const nums = (s: string) => { const m = [s.match(/^[^\p{L}\p{N}]*(\d{1,4})(?=\D|$)/u), s.match(/(?:^|\D)(\d{1,4})[^\p{L}\p{N}]*$/u)]; return m.filter(Boolean).map(x => +x![1]); };
  const hist = new Map<number, number>();
  pages.forEach((p, i) => new Set(edge(p, i).flatMap(l => nums(l.s)).map(n => n - i)).forEach(o => hist.set(o, (hist.get(o) || 0) + 1)));
  const top = [...hist].sort((a, b) => b[1] - a[1])[0];
  const offset = top && top[1] >= Math.max(3, pages.length * 0.25) ? top[0] : null;
  const key = (l: Line, i: number) => {
    let s = l.s;
    if (offset !== null) { const n = String(i + offset); s = s.replace(new RegExp(`^[^\\p{L}\\p{N}]*${n}(?!\\d)|(?<!\\d)${n}[^\\p{L}\\p{N}]*$`, 'u'), ''); }
    return norm(s) + '|' + Math.round(l.z) + '|' + (l.y < heights[i] / 2 ? 't' : 'b');
  };
  const count = new Map<string, number[]>();
  pages.forEach((p, i) => edge(p, i).forEach(l => { const k = key(l, i); (count.get(k) || count.set(k, []).get(k)!).push(l.y); }));
  return {
    offset,
    pages: pages.map((p, i) => {
      const drop = new Set(edge(p, i).filter(l => {
        if (monoShare(l, mono) > 0.75 && /[\p{L}{}();]/u.test(l.s)) return (count.get(key(l, i)) || []).length >= Math.max(6, pages.length * 0.08) && norm(l.s).length > 3; // 쪽 끝에 걸린 코드
        if (offset !== null && new RegExp(`^[^\\p{L}\\p{N}]*${i + offset}[^\\p{L}\\p{N}]*$`, 'u').test(l.s)) return true;
        if (/^[-–—]\s*\d{1,4}\s*[-–—]$/.test(l.s) || /^[ivxl]{1,6}$/.test(l.s)) return true;
        if (offset !== null && l.s.length < 70 && new RegExp(`^${i + offset}\\s+\\D|\\D\\s+${i + offset}$`).test(l.s)) return true; // "2.1 설치 25"처럼 쪽번호가 붙은 머리말
        const ys = count.get(key(l, i))!;
        const talk = /^["“”「『‘']/.test(l.s) || END.test(l.s) || TALK.test(l.s); // 쪽 끝에 우연히 여러 번 걸린 짧은 대사나 문장은 지우지 않는다
        return ys.filter(y => Math.abs(y - l.y) < heights[i] * 0.012).length >= (talk ? Math.max(6, pages.length * 0.1) : 3);
      }));
      for (const l of edge(p, i)) if (l.s.length < 70 && [...drop].some(d => d !== l && Math.abs(d.y - l.y) < 3)) drop.add(l);
      return p.filter(l => !drop.has(l));
    }),
  };
}

const PARTICLE = /^(은|는|이|가|을|를|에|의|로|도|와|과|만|고|며|다|요|서|게|지|면|들|께|야|나|까|던|된|한|할|해|했|하|되|였|었|았|습니다|니다|에서|에게|으로|부터|까지|처럼|보다|이다|있다|했다|한다|된다)[.,!?"”’]*$/;

export interface Assembled { blocks: Block[]; lineBlock: Map<Line, number>; offset: number | null }

export function assemble(raw: Line[][], heights: number[], figs: Fig[][] = [], widths: number[] = [], mono: Map<string, number> = new Map(), boxes: Frame[][] = [], orns: Box[][] = []): Assembled {
  const { pages, offset } = stripFurniture(raw, heights, mono);
  // 그림마다 '이 줄 앞'이라는 자리를 정한다. 같은 단에서 그림 아래에 처음 나오는 줄이다
  const before = new Map<Line, { f: Fig; pg: number }[]>(); let wait: { f: Fig; pg: number }[] = [];
  pages.forEach((p, i) => {
    const fs = [...figs[i] || []].sort((a, b) => a.y0 - b.y0), put = (l: Line, x: { f: Fig; pg: number }) => (before.get(l) || before.set(l, []).get(l)!).push(x);
    if (p.length && wait.length) { wait.forEach(x => put(p[0], x)); wait = []; }
    for (const f of fs) { const over = (l: Line) => l.col === 0 || Math.min(l.r, f.x1) - Math.max(l.x, f.x0) > 0, at = p.find(l => l.y - l.z * 0.5 > f.y1 - 3 && over(l)) ; at ? put(at, { f, pg: i }) : wait.push({ f, pg: i }); }
  });
  // 장식 그림 바로 아래에 오는 줄. 매 쪽 같은 높이에 있으면 쪽 꾸밈이다
  const scene = new Set<Line>(), oy = new Map<number, number>(), okey = (b: Box) => Math.round(b.y0 / 4); orns.flat().forEach(b => oy.set(okey(b), (oy.get(okey(b)) || 0) + 1));
  if (orns.flat().length <= pages.length * 1.5) { let carry = false; pages.forEach((p, i) => { if (p.length && carry) { scene.add(p[0]); carry = false; } for (const o of orns[i] || []) { if (oy.get(okey(o))! >= Math.max(4, pages.length * 0.03)) continue; const at = p.find(l => l.y - l.z * 0.5 > o.y1 - 3); at ? scene.add(at) : carry = true; } }); }
  const pic = ({ f, pg }: { f: Fig; pg: number }): { b: Block; ls: Line[] } => { const w = widths[pg], h = heights[pg], r = (v: number) => Math.round(v * 1e4) / 1e4; return { b: { t: 'img', s: '', pg, k: f.k, box: [r(f.x0 / w), r(f.y0 / h), r(f.x1 / w), r(f.y1 / h)], ar: Math.round((f.x1 - f.x0) / (f.y1 - f.y0) * 100) / 100, ...(f.orn ? { sc: 3 } : {}) }, ls: [] }; };
  const lines = pages.flat();
  const sizes = new Map<number, number>();
  for (const l of lines) sizes.set(l.z, (sizes.get(l.z) || 0) + l.s.length);
  const body = [...sizes].sort((a, b) => b[1] - a[1])[0]?.[0] || 10;
  const isBody = (l: Line) => Math.abs(l.z - body) < body * 0.09;

  // 단별 좌우 끝
  const metric = (ls: Line[]): Metric => {
    const xs = ls.map(l => Math.round(l.x)); const c = new Map<number, number>(); xs.forEach(x => c.set(x, (c.get(x) || 0) + 1));
    const near = (x: number) => (c.get(x - 1) || 0) + (c.get(x) || 0) + (c.get(x + 1) || 0);
    const left = [...c.keys()].sort((a, b) => a - b).find(x => near(x) >= Math.max(2, ls.length * 0.12)) ?? Math.min(...xs);
    return { left, right: pct(ls.map(l => l.r), 0.93) };
  };
  const groups = new Map<string, Line[]>(), g2 = new Map<string, Line[]>();
  const put = (m: Map<string, Line[]>, k: string, l: Line) => (m.get(k) || m.set(k, []).get(k)!).push(l);
  for (const l of lines) if (isBody(l)) { put(groups, `${l.pg}|${l.col}`, l); put(g2, `${l.pg % 2}|${l.col}`, l); }
  const gm = new Map([...g2].map(([k, v]) => [k, metric(v)])), cache = new Map<string, Metric>();
  const met = (l: Line): Metric => {
    const k = `${l.pg}|${l.col}`; let m = cache.get(k);
    if (!m) { const v = groups.get(k) || [], d = gm.get(`${l.pg % 2}|${l.col}`); m = v.length >= 8 || !d ? (v.length ? metric(v) : { left: l.x, right: l.r }) : d; if (d && m !== d && Math.abs(m.left - d.left) < body * 2.5) m = { left: Math.min(m.left, d.left), right: Math.max(m.right, Math.min(d.right, m.right + body)) }; cache.set(k, m); }
    return m;
  };
  const dys: number[] = [];
  for (let i = 1; i < lines.length; i++) { const a = lines[i - 1], b = lines[i]; if (a.pg === b.pg && a.col === b.col && b.y > a.y && isBody(a) && isBody(b)) dys.push(b.y - a.y); }
  const lead = pct(dys, 0.4) || body * 1.6;

  // 줄 끝에서 단어가 잘렸는지 판단하기 위한 어휘
  const voc = new Map<string, number>();
  const clean = (w: string) => w.replace(/^["“‘'(\[「『<]+|[.,!?…"”’')\]」』>:;]+$/g, '');
  for (const l of lines) l.s.split(' ').slice(1, -1).forEach(w => { const c = clean(w); if (c) voc.set(c, (voc.get(c) || 0) + 1); });
  const model = learn(lines.map(l => l.s)), pj = new Map<Line, number>(); let hi = 0, seen = 0, agree = 0, sure = 0;
  for (let i = 1; i < lines.length; i++) {
    const a = lines[i - 1], b = lines[i]; if (!isBody(a) || !isBody(b) || !/[가-힣]$/.test(a.s) || !/^[가-힣]/.test(b.s)) continue;
    const p = model.p(a.s, b.s); pj.set(b, p); seen++; if (p > 0.9) hi++; if (p > 0.97 || p < 0.03) { sure++; if ((p > 0.5) !== a.trail) agree++; }
  }
  const charWrap = seen > 0 && hi / seen > 0.14; // 단어 중간에서 줄을 바꾸는 조판인가
  const trustTrail = charWrap && sure > 30 && agree / sure > 0.93; // 줄 끝 공백이 실제 띄어쓰기를 뜻하는 파일인가
  const glue = (a: Line, b: Line): string => {
    const A = a.s.split(' ').at(-1)!, B = b.s.split(' ')[0], cb = clean(B), ca = clean(A);
    if (/[A-Za-z]-$/.test(A) && /^[a-z]/.test(B)) { const j = ca.replace(/-$/, '') + cb; return voc.has(ca + cb) && !voc.has(j) ? '' : '\b'; }
    const x = A.at(-1)!, y = B[0];
    if (charWrap && !(/[가-힣]/.test(x) && /[가-힣]/.test(y))) {
      if (/[(\[「『“‘·]/.test(x) || /[,.!?)\]」』”’%·(]/.test(y)) return '';
      if (/\d/.test(x) && /[\d가-힣]/.test(y) || /\d[.,]$/.test(A) && /\d/.test(y) || x === '제' && /\d/.test(y)) return '';
      if (/[)\]」』”’%A-Za-z]/.test(x) && /^(은|는|이|가|을|를|의|에|도|로|와|과|만|고|라고|라는|라며|이라|이다|에서|으로|까지|부터)/.test(B) && !/^(이런|이번|이날|이후|가장|만약|도시|과거)/.test(B)) return '';
      if (/[A-Za-z]/.test(x) && /[A-Za-z]/.test(y)) return voc.has(ca + cb) && !(voc.has(ca) && voc.has(cb)) ? '' : ' ';
    }
    if (!CJK.test(x) || !CJK.test(y)) return /[A-Za-z0-9]$/.test(A) && CJK.test(B[0]) && charWrap && PARTICLE.test(B) ? '' : ' ';
    if (/[\u3040-\u30ff\u4e00-\u9fff]$/.test(A) && /^[\u3040-\u30ff\u4e00-\u9fff]/.test(B)) return '';
    const p = pj.get(b) ?? (/[가-힣]$/.test(a.s) && /^[가-힣]/.test(b.s) ? model.p(a.s, b.s) : null);
    if (p === null) return charWrap && trustTrail ? (a.trail ? ' ' : '') : ' ';
    if (!charWrap) return p > 0.975 ? '' : ' ';
    return trustTrail && p > 0.02 && p < 0.98 ? (a.trail ? ' ' : '') : p > 0.5 ? '' : ' ';
  };

  // 인쇄된 차례 쪽
  const tocPg = new Set<number>();
  pages.forEach((p, i) => {
    const n = p.filter(l => TOC_LINE.test(l.s)).length, t = p.some(l => isTocTitle(l.s));
    if (i < pages.length * 0.3 + 3 && ((t && n >= 2) || (n >= 4 && n >= p.length * 0.4 && (tocPg.has(i - 1) || p.some(l => /[.·…]{3,}/.test(l.s)))))) tocPg.add(i);
  });
  const printed = new Set<string>();
  for (const i of tocPg) for (const l of pages[i]) if (TOC_LINE.test(l.s)) { const k = norm(l.s.replace(/(?:[.·…․‥]\s*)*\s*\d+\s*$/, '')); if (k.length >= 3) printed.add(k); }

  const frames = codeFrames(boxes, pages, mono), codes = findCode(lines, { mono, frames, body, lead, skip: l => tocPg.has(l.pg), left: l => met(l as Line).left, right: l => met(l as Line).right });
  if (!codes.size) for (const l of lines) delete l.c; // 코드 책이 아니면 문장 속 코드 표시도 하지 않는다

  // 쪽 아래 작은 글씨 = 각주
  const notes = new Set<Line>();
  for (const p of pages) for (const c of [0, 1, 2]) {
    const q = p.filter(l => l.col === c); let i = q.length - 1;
    while (i >= 0 && q[i].z < body * 0.9 && !tocPg.has(q[i].pg) && !codes.has(q[i])) i--;
    if (i >= 0 && i < q.length - 1 && q.length - 1 - i <= Math.max(8, q.length * 0.4)) q.slice(i + 1).forEach(l => notes.add(l));
  }

  const gapAbove = (i: number) => { const a = lines[i - 1], b = lines[i]; return !a || a.pg !== b.pg || a.col !== b.col || b.y < a.y ? Infinity : b.y - a.y; };
  const gapBelow = (i: number) => i + 1 >= lines.length ? Infinity : gapAbove(i + 1);
  const head = (i: number): number => {
    const l = lines[i], s = l.s;
    if (tocPg.has(l.pg) || notes.has(l) || s.length > 70 || !/[\p{L}\p{N}]/u.test(s)) return 0;
    const lv = headingLevel(s), big = l.z >= body * 1.17;
    if (big) return /[,]$/.test(s) && s.length > 30 ? 0 : lv || 9;
    const m = met(l), up = gapAbove(i) > lead * 1.4, dn = gapBelow(i) > lead * 1.4, short = l.r < m.right - body * 3;
    const centered = l.x > m.left + body * 2.5 && Math.abs((l.x - m.left) - (m.right - l.r)) < body * 2;
    if (lv && short && up && (dn || centered || gapAbove(i) === Infinity || s.length < 25)) return lv;
    if (printed.has(norm(s)) && short && up) return 2;
    if (/^(\d{1,3}|[IVXLC]{1,6})\.?$/.test(s) && up && (dn || centered)) return 2;
    if (/^\d{1,2}(\.\d{1,2}){0,2}\.?\s+\S/.test(s) && up && dn && l.z > body * 1.04 && !END.test(s)) return 3;
    return 0;
  };

  // 작은 글씨로 들여 쓴 인용문·머리글. 쪽 아래에 걸려 각주로 잡힌 줄도 되찾는다
  const quotes: Map<QLine, Quote> = findQuotes(lines, { body, lead, notes, skip: (l, i) => tocPg.has(l.pg) || codes.has(l as Line) || isBreak(l.s) || (notes.has(l as Line) ? !!headingLevel(l.s) : head(i) > 0), left: l => met(l as Line).left, right: l => met(l as Line).right, pic: l => before.has(l as Line) });
  for (const l of quotes.keys()) notes.delete(l as Line);
  const edge = (l: Line): Metric => { const q = quotes.get(l), m = met(l); return q ? { left: m.left + q.left, right: m.right + q.right } : m; };

  const blocks: Block[] = [], lineBlock = new Map<Line, number>();
  let cur: { b: Block; ls: Line[] } | null = null, hold: { b: Block; ls: Line[] }[] = [], prev: Line | null = null, note: { b: Block; ls: Line[] } | null = null;
  const emit = (x: { b: Block; ls: Line[] }) => {
    if (!x.b.s.trim() && x.b.t !== 'img') return;
    if (x.b.r) { // 번호가 두 줄로 갈라진 경우("1" / "24)") 다시 합친다
      const o: Ref[] = []; for (const r of x.b.r) { const p = o.at(-1); if (p && p.a === r.a && /^[\[(]?\d+$/.test(p.l) && /^\d*[\])]?$/.test(r.l) && LABEL.test(p.l + r.l)) { p.l += r.l; p.k ||= r.k; } else o.push(r); } x.b.r = o;
    } blocks.push(x.b); x.ls.forEach(l => lineBlock.set(l, blocks.length - 1)); };
  const close = () => { if (cur) emit(cur); cur = null; hold.forEach(emit); hold = []; note = null; };
  const attach = (b: Block, l: Line, at: number) => { for (const r of l.refs || []) (b.r ||= []).push({ ...r, a: r.a + at }); for (const [x, y] of l.c || []) { const q = b.c?.at(-1); if (q && x + at - q[1] <= 1 && (x + at === q[1] || b.s[q[1]] === ' ')) q[1] = y + at; else (b.c ||= []).push([x + at, y + at]); } };
  const add = (c: { b: Block; ls: Line[] }, a: Line, b: Line) => {
    const g = glue(a, b), end = c.b.s.length; if (g === '\b') c.b.s = c.b.s.replace(/-$/, ''); else c.b.s += g;
    if (b.lead && !b.s.startsWith(b.lead)) (c.b.r ||= []).push({ a: end, l: b.lead, k: b.key, pg: b.pg }); // 줄이 바뀌면서 맨 앞에 온 주석 번호
    if (c.b.c) c.b.c = c.b.c.filter(q => (q[1] = Math.min(q[1], c.b.s.length)) > q[0]); attach(c.b, b, c.b.s.length); c.b.s += b.s; c.ls.push(b);
  };
  const start = (t: Block['t'], l: Line): { b: Block; ls: Line[] } => { const pre = l.lead && !l.s.startsWith(l.lead) ? l.lead + ' ' : '', b: Block = { t, s: pre + l.s, pg: l.pg }; attach(b, l, pre.length); return { b, ls: [l] }; };
  let lastNo = 0, noteNo = 0; // 주석 목록의 직전 번호
  const entryNo = (l: Line) => { const m = l.lead && !l.s.startsWith(l.lead) ? [0, bare(l.lead)] : l.s.match(l.key ? /^[\[(]?(\d{1,4})[)\]]?\s*\S/ : /^[\[(]?(\d{1,4})[)\]]\s*\S/); return m && /^\d+$/.test(String(m[1])) ? +m[1] : 0; };
  const tokenW = (s: string) => { let w = 0; for (const ch of s.split(' ')[0]) w += CJK.test(ch) ? 0.95 : 0.5; return w; };
  let headLv = 0;
  // 문단 사이의 간격을 모아 두었다가, 이 책의 보통 간격보다 눈에 띄게 넓은 곳만 장면 전환으로 본다
  const gaps: { b: Block; dy: number }[] = [], ends: Block[] = [], noted = new Set([...notes].map(l => l.pg)), full = pages.filter(p => p.length > 8), foot = pct(full.map(p => p.at(-1)!.y), 0.7), roof = pct(full.map(p => p[0].y), 0.4); let paras = 0;
  const space = (l: Line, b: Block, clear: boolean) => {
    paras++; if (/^([•·▪●■◆○◇□▶▷※*]|[-–]\s|\d{1,3}[.)]\s|[①-⑳])/.test(b.s) || !prev || !clear || !END.test(prev.s)) return;
    if (prev.pg === l.pg && prev.col === l.col) { if (b.t === 'quote' ? l.y - prev.y > lead * 2.6 : !quotes.has(prev)) gaps.push({ b, dy: l.y - prev.y }); }
    else if (l.pg === prev.pg + 1 && !l.col && !prev.col && !quotes.has(prev)) { if (full.length > 5 && l.y > roof + lead * 1.6 && l.y < roof + lead * 6) gaps.push({ b, dy: l.y - roof + lead }); else if (full.length > 5 && prev.y < foot - lead * 3 && !noted.has(prev.pg) && !figs[l.pg]?.length && !figs[prev.pg]?.length) ends.push(b); }
  };
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i], pics = before.get(l); let gapped = false;
    if (pics) { gapped = !!cur && (cur.b.t === 'p' || cur.b.t === 'quote') && !!prev && !END.test(prev.s); for (const x of pics) cur ? hold.push(pic(x)) : emit(pic(x)); }
    const cg = codes.get(l); if (cg) {
      if (cg.ls[0] !== l) continue;
      const x = { b: { t: 'code', s: cg.s, pg: l.pg } as Block, ls: cg.ls as Line[] };
      for (const q of x.ls.slice(1)) for (const f of before.get(q) || []) cur ? hold.push(pic(f)) : emit(pic(f));
      if (cur && (cur.b.t === 'p' || cur.b.t === 'quote') && prev && (prev.pg !== l.pg || prev.col !== l.col) && !END.test(prev.s) && !/[:：]$/.test(prev.s)) { hold.push(x); continue; } // 문장 중간에 끼어든 코드
      close(); emit(x); prev = null; continue;
    }
    if (scene.has(l) && !notes.has(l) && !head(i) && !pics && blocks.length && cur?.b.t !== 'h' && (!prev || END.test(prev.s))) { close(); if (!/^(break|h|toc)$/.test(blocks.at(-1)!.t)) emit({ b: { t: 'break', s: '* * *', pg: l.pg }, ls: [] }); prev = null; }
    if (notes.has(l)) {
      const p: Line | undefined = note?.ls.at(-1);
      if (note && p && p.pg === l.pg && p.col === l.col && l.y - p.y < lead * 1.3 && !l.lead && !/^([\[(]?\d{1,3}[)\].\s]|[*†‡])/.test(l.s) && !(+(l.s.match(/^\d{1,3}/)?.[0] || 0) === noteNo + 1 && noteNo)) add(note, p, l);
      else { note = start('note', l); hold.push(note); noteNo = +(bare(l.lead || '') || l.s.match(/^[\[(]?(\d{1,3})/)?.[1] || 0) || noteNo; }
      continue;
    }
    if (tocPg.has(l.pg)) { close(); emit({ b: { t: 'toc', s: l.s.replace(/(?:[.·…․‥]\s*){3,}/, ' … '), pg: l.pg }, ls: [l] }); prev = null; continue; }
    if (isBreak(l.s)) { close(); emit({ b: { t: 'break', s: l.s, pg: l.pg }, ls: [l] }); prev = null; continue; }
    const h = head(i);
    if (h) {
      if (cur && cur.b.t === 'h' && prev && prev.pg === l.pg && Math.abs(prev.z - l.z) < 1 && l.y - prev.y < l.z * 2.3 && !(headingLevel(l.s) && headLv)) add(cur, prev, l);
      else { close(); cur = start('h', l); cur.b.lv = h; cur.b.z = l.z; headLv = headingLevel(l.s); }
      prev = l; continue;
    }
    let brk = !cur || cur.b.t === 'h' || !prev; const no = entryNo(l);
    if (no && !brk && (no === lastNo + 1 && (no > 1 || END.test(prev!.s)) && (l.x - edge(l).left < body * 2.5) && (l.key || !l.lead || END.test(prev!.s)))) brk = true;
    if (!brk && /^[●■◆○◇□▶▷※•]\s*\S/.test(l.s)) brk = true;
    if (!brk && prev) {
      const m = edge(l), pm = edge(prev), same = prev.pg === l.pg && prev.col === l.col, ind = l.x - m.left, pind = prev.x - pm.left;
      if (quotes.get(l) !== quotes.get(prev) || Math.abs(l.z - prev.z) > body * 0.12) brk = true;
      else if (same && !gapped && l.y - prev.y > lead * 1.45) brk = true;
      else if (ind > body * 0.6 && ind < body * 4 && Math.abs(ind - pind) > body * 0.5) brk = true;
      else if (ind > body * 0.6 && cur!.ls.length === 1 && END.test(prev.s)) brk = true;
      else if (pm.right - prev.r > (tokenW(l.s) + 0.6) * body && (END.test(prev.s) || TALK.test(l.s) || pm.right - prev.r > 6 * body)) brk = true;
      else if (TALK.test(l.s) && /^["“「『]/.test(l.s) && END.test(prev.s) && pm.right - prev.r > body * 1.2) brk = true;
    }
    if (brk) { close(); const was = blocks.at(-1); cur = start(quotes.has(l) ? 'quote' : 'p', l); space(l, cur.b, !pics && was?.t !== 'h' && was?.t !== 'img'); if (no) lastNo = no; } else add(cur!, prev!, l);
    prev = l;
  }
  close(); wait.forEach(x => emit(pic(x)));
  const usual = pct(gaps.filter(g => g.b.t === 'p').map(g => g.dy), 0.5) || lead, big = gaps.filter(g => g.dy > Math.max(lead * 1.7, usual * 1.4)); if (big.length <= Math.max(3, paras * 0.12)) big.forEach(g => g.b.sc = 2);
  if (ends.length <= Math.max(3, pages.length * 0.12)) ends.forEach(b => b.sc ||= 1);

  // 크기만으로 잡힌 제목은 크기 순으로 단계 부여
  const zs = [...new Set(blocks.filter(b => b.t === 'h').map(b => b.z!))].sort((a, b) => b - a);
  const known = new Map<number, number>(); for (const b of blocks) if (b.t === 'h' && b.lv! < 9 && !known.has(b.z!)) known.set(b.z!, b.lv!);
  for (const b of blocks) if (b.t === 'h' && b.lv === 9) b.lv = known.get(b.z!) ?? Math.min(4, zs.indexOf(b.z!) + 1);
  return { blocks, lineBlock, offset };
}

/** pdfjs 문서 → Doc */
export async function importPdf(pdf: any, fallback: string, onProgress?: (n: number, of: number) => void, OPS?: Record<string, number>): Promise<Doc> {
  let figs: Fig[][] = []; const raws: Run[][] = [], boxes: Frame[][] = [], orns: Box[][] = [], flagged = new Set<string>();
  const raw: Line[][] = [], hs: number[] = [], ws: number[] = [], warnings: string[] = []; let empty = 0, bad = 0, chars = 0, vert = 0; const dests = new Map<string, any>();
  for (let n = 1; n <= pdf.numPages; n++) {
    const page = await pdf.getPage(n), vp = page.getViewport({ scale: 1 }), v = vp.transform, tc = await page.getTextContent();
    const links: { x0: number; y0: number; x1: number; y1: number; k: string }[] = [];
    for (const an of await page.getAnnotations().catch(() => [])) if (an.subtype === 'Link' && an.dest) { const [a, b, c, d] = an.rect, P = [[a, b], [c, d]].map(([x, y]) => [v[0] * x + v[2] * y + v[4], v[1] * x + v[3] * y + v[5]]), k = typeof an.dest === 'string' ? an.dest : JSON.stringify(an.dest); dests.set(k, an.dest); links.push({ x0: Math.min(P[0][0], P[1][0]), x1: Math.max(P[0][0], P[1][0]), y0: Math.min(P[0][1], P[1][1]), y1: Math.max(P[0][1], P[1][1]), k }); }
    const runs: Run[] = [], turned: Box[] = [];
    for (const it of tc.items) {
      if (it.str === undefined) continue;
      if (!it.str.trim()) { if (it.str && runs.length) { const q = runs.at(-1)!; q.sp = true; q.gap = it.width / q.z; } continue; }
      const m = it.transform, a = v[0] * m[0] + v[2] * m[1], b = v[1] * m[0] + v[3] * m[1], c = v[0] * m[2] + v[2] * m[3], d = v[1] * m[2] + v[3] * m[3];
      if (tc.styles?.[it.fontName]?.vertical) vert++; if (tc.styles?.[it.fontName]?.fontFamily === 'monospace') flagged.add(it.fontName);
      const turn = Math.abs(b) > Math.abs(a) * 0.2, x = v[0] * m[4] + v[2] * m[5] + v[4], y = v[1] * m[4] + v[3] * m[5] + v[5], z = Math.hypot(c, d);
      if (turn) { if (Math.abs(a) < Math.abs(b) * 0.05) turned.push(b < 0 ? { x0: x - z, x1: x, y0: y - it.width, y1: y } : { x0: x, x1: x + z, y0: y, y1: y + it.width }); continue; } // 회전된 글자(워터마크, 축 이름)
      if (x < -5 || y < -5 || x > vp.width + 5 || y > vp.height + 5 || z < 1) continue;
      const lead = it.str.match(/^\s+/); if (lead && runs.length) runs.at(-1)!.sp = true;
      const s = it.str.normalize('NFC').replace(/[\u2e80-\u2fdf]/g, (c: string) => c.normalize('NFKC')).replace(/\u02bb/g, '‘'); chars += s.length; bad += (s.match(/[\ue000-\uf8ff\ufffd]/g) || []).length;
      const cx = x + it.width / 2, cy = y - z * 0.3, k = links.find(l => cx >= l.x0 - 1 && cx <= l.x1 + 1 && cy >= l.y0 - 2 && cy <= l.y1 + 2)?.k;
      runs.push({ s, x, y, w: it.width, z, sp: false, k, f: it.fontName });
    }
    let fg: Fig[] = []; const fr: Frame[] = [], or: Box[] = []; if (OPS && n > 1) try { fg = findFigures(await page.getOperatorList(), OPS, v, vp.width, vp.height, runs, turned, fr, or); } catch { /* 그림 없이 진행 */ }
    figs.push(fg); boxes.push(fr); orns.push(or); raws.push(runs); hs.push(vp.height); ws.push(vp.width); page.cleanup(); onProgress?.(n, pdf.numPages);
    if (n % 20 === 0) await new Promise(r => setTimeout(r));
  }
  if (chars < pdf.numPages * 12) throw new Error('SCANNED');
  const mono = monoFonts(raws, flagged);
  // 위아래에 줄만 있는 코드 목록은 표가 아니다
  if (mono.size) figs = figs.map((fs, i) => fs.filter(f => { if (f.id || f.grid) return true; let m = 0, n = 0; const t: string[] = []; for (const r of raws[i]) if (r.x + r.w / 2 > f.x0 && r.x + r.w / 2 < f.x1 && r.y - r.z * 0.3 > f.y0 && r.y - r.z * 0.3 < f.y1 && !/^\s*\d{1,4}\s*$/.test(r.s)) { n += r.s.length; if (mono.has(r.f!)) { m += r.s.length; t.push(r.s); } } return !(n && m > n * 0.8 && (f.k === 'tbl' ? t.some(codey) : t.filter(codey).length > t.length * 0.3)); }));
  figs = dropRepeated(figs); markOrnaments(figs, ws, hs);
  raws.forEach((runs, i) => { // 그림과 표 안의 글자는 그림으로 보이므로 본문에서 뺀다
    const inFig = (r: Run) => figs[i].some(f => r.x + r.w / 2 > f.x0 && r.x + r.w / 2 < f.x1 && r.y - r.z * 0.3 > f.y0 && r.y - r.z * 0.3 < f.y1), ls = pageLines(figs[i].length ? runs.filter(r => !inFig(r)) : runs, ws[i], i, mono);
    if (!figs[i].length && ls.reduce((k, l) => k + l.s.length, 0) < 15) empty++; raw.push(ls);
  });
  if (empty > pdf.numPages * 0.2) warnings.push(`empty:${empty}`);
  if (bad > chars * 0.03) warnings.push('font');
  if (vert > 50) warnings.push('vertical');
  const { blocks, lineBlock } = assemble(raw, hs, figs, ws, mono, boxes, orns);

  // 주석 번호의 링크가 가리키는 블록
  const where = new Map<string, { pi: number; y: number | null } | null>();
  for (const k of new Set(blocks.flatMap(b => b.r?.map(r => r.k).filter((x): x is string => !!x) || []))) {
    let v = null; try { const raw0 = dests.get(k), d = typeof raw0 === 'string' ? await pdf.getDestination(raw0) : raw0; if (d?.[0] != null) { const pi = typeof d[0] === 'number' ? d[0] : await pdf.getPageIndex(d[0]), yv = d[1]?.name === 'XYZ' ? d[3] : /^FitB?H$/.test(d[1]?.name) ? d[2] : d[1]?.name === 'FitR' ? d[5] : null; v = { pi, y: yv == null ? null : hs[pi] - yv }; } } catch { /* 깨진 링크 */ } where.set(k, v);
  }
  linkNotes(blocks, r => {
    const w = r.k ? where.get(r.k) : null; if (!w) return null; const n = bare(r.l); let best: number | null = null, bd = Infinity;
    for (const pi of [w.pi, w.pi + 1]) for (const l of raw[pi] || []) { const b = lineBlock.get(l); if (b === undefined || lineBlock.get(raw[pi][raw[pi].indexOf(l) - 1]) === b) continue; const lab = l.lead ? bare(l.lead) : bare(l.s.match(/^[\[(]?([\d*†‡§]+)/)?.[1] || ''); if (lab !== n) continue; const d = Math.abs(l.y - (w.y ?? 0)) + (pi - w.pi) * hs[w.pi]; if (d < bd) { bd = d; best = b; } }
    return best;
  });

  // PDF 책갈피 → 블록 위치
  const first = new Map<number, number>(); blocks.forEach((b, i) => { if (b.pg !== undefined && !first.has(b.pg)) first.set(b.pg, i); });
  const nextFirst = (p: number) => { for (let q = p; q < pdf.numPages; q++) if (first.has(q)) return first.get(q)!; return -1; };
  const outline: Mark[] = [];
  const walk = async (items: any[], lv: number) => {
    for (const it of items || []) {
      try {
        const d = typeof it.dest === 'string' ? await pdf.getDestination(it.dest) : it.dest;
        if (d?.[0] != null) {
          const pi = typeof d[0] === 'number' ? d[0] : await pdf.getPageIndex(d[0]), key = norm(it.title);
          let at = -1;
          for (const [i, b] of blocks.entries()) { if (b.pg! > pi + 1) break; if (b.pg! >= pi && b.t !== 'toc' && b.s.length < 120) { const k = norm(b.s); if (k && (k === key || (b.t === 'h' && k.length > 2 && (key.includes(k) || k.includes(key))))) { at = i; break; } } }
          if (at < 0) {
            const yv = d[1]?.name === 'XYZ' ? d[3] : d[1]?.name === 'FitH' ? d[2] : null;
            if (yv != null && raw[pi]) { const y = hs[pi] - yv; const l = raw[pi].filter(l => lineBlock.has(l) && l.y >= y - 2).sort((a, b) => a.y - b.y)[0]; if (l && l.y > hs[pi] * 0.2) at = lineBlock.get(l)!; }
          }
          if (at < 0) at = nextFirst(pi);
          if (at >= 0 && it.title.trim()) outline.push({ b: at, title: it.title.replace(/\s+/g, ' ').trim(), lv });
        }
      } catch { /* 깨진 책갈피는 건너뛴다 */ }
      await walk(it.items, lv + 1);
    }
  };
  await walk(await pdf.getOutline().catch(() => null) || [], 1);
  const meta = await pdf.getMetadata().catch(() => null), info = meta?.info || {};
  const okTitle = info.Title && !/^about:|^https?:|^title$|untitled|제목\s*없음|microsoft|\.(hwp|docx?|indd|pdf|qxd)$/i.test(info.Title) && !/[\ufffd]|[À-ÿ]{3}/.test(info.Title);
  return { title: (okTitle ? info.Title : fallback).trim(), author: /^(author|user|admin|owner|unknown)?$/i.test(info.Author || '') ? '' : info.Author.trim(), blocks, outline, pages: pdf.numPages, warnings };
}
