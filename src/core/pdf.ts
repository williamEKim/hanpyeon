import type { Block, Doc, Mark } from './types.ts';
import { headingLevel, isBreak, isTocTitle, norm, TOC_LINE } from './headings.ts';

interface Run { s: string; x: number; y: number; w: number; z: number; sp: boolean }
export interface Line { s: string; x: number; r: number; y: number; z: number; pg: number; col: number; trail: boolean; full?: boolean }
interface Metric { left: number; right: number }

const CJK = /[\u3000-\u9fff\uac00-\ud7af\uf900-\ufaff\uff00-\uffef]/;
const END = /[.!?…。！？][)\]"”’'」』>]*$/;
const TALK = /^["“‘「『〈<]|^[-–—]\s/;
const median = (a: number[]) => a.length ? [...a].sort((x, y) => x - y)[a.length >> 1] : 0;
const pct = (a: number[], p: number) => a.length ? [...a].sort((x, y) => x - y)[Math.min(a.length - 1, Math.floor(a.length * p))] : 0;

/** 글자 조각 → 줄. 2단 편집이면 왼쪽 단을 먼저 읽는다. */
export function pageLines(runs: Run[], width: number, pg: number): Line[] {
  const rows: { y: number; z: number; r: Run[] }[] = [];
  for (const r of [...runs].sort((a, b) => a.y - b.y)) {
    let hit;
    for (let i = rows.length - 1; i >= 0 && i > rows.length - 5; i--)
      if (Math.abs(rows[i].y - r.y) < 0.5 * Math.max(rows[i].z, r.z)) { hit = rows[i]; break; }
    if (hit) { hit.r.push(r); if (r.z > hit.z) { hit.z = r.z; hit.y = r.y; } }
    else rows.push({ y: r.y, z: r.z, r: [r] });
  }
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
    let s = ''; const zs = new Map<number, number>();
    rs.forEach((r, i) => {
      const p = rs[i - 1];
      if (p && !/\s$/.test(s) && !/^\s/.test(r.s) && (p.sp || r.x - (p.x + p.w) > 0.19 * Math.min(p.z, r.z))) s += ' ';
      s += r.s; const k = Math.round(r.z * 2) / 2; zs.set(k, (zs.get(k) || 0) + r.s.length);
    });
    const z = [...zs].sort((a, b) => b[1] - a[1])[0][0];
    const last = rs.at(-1)!;
    return { s: s.replace(/[\u0000-\u0008\u000b-\u001f\u200b\ufeff]/g, '').replace(/[ \t\u00a0]+/g, ' ').trim(), x: rs[0].x, r: Math.max(...rs.map(r => r.x + r.w)), y: rs.find(r => Math.abs(r.z - z) < 0.6)?.y ?? rs[0].y, z, pg, col, trail: last.sp || /\s$/.test(last.s) };
  };
  if (!gut) return segRows.map(r => mk(r.flatMap(s => s.r), 0)).filter(l => l.s);
  const out: Line[] = []; let L: Line[] = [], R: Line[] = [];
  const flush = () => { out.push(...L, ...R); L = []; R = []; };
  for (const row of segRows) {
    if (row.some(s => s.x < gut && s.e > gut)) { flush(); const l = mk(row.flatMap(s => s.r), 0); l.full = true; out.push(l); continue; }
    const l = row.filter(s => s.e <= gut).flatMap(s => s.r), r = row.filter(s => s.x >= gut).flatMap(s => s.r);
    if (l.length) L.push(mk(l, 1)); if (r.length) R.push(mk(r, 2));
  }
  flush(); return out.filter(l => l.s);
}

/** 반복되는 머리말·꼬리말·쪽번호를 지운다. 장 제목("제1장", "제2장")은 지우지 않도록 쪽번호와 연동된 숫자만 센다. */
export function stripFurniture(pages: Line[][], heights: number[]): { pages: Line[][]; offset: number | null } {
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
        if (offset !== null && new RegExp(`^[^\\p{L}\\p{N}]*${i + offset}[^\\p{L}\\p{N}]*$`, 'u').test(l.s)) return true;
        if (/^[-–—]\s*\d{1,4}\s*[-–—]$/.test(l.s) || /^[ivxl]{1,6}$/.test(l.s)) return true;
        if (offset !== null && l.s.length < 70 && new RegExp(`^${i + offset}\\s+\\D|\\D\\s+${i + offset}$`).test(l.s)) return true; // "2.1 설치 25"처럼 쪽번호가 붙은 머리말
        const ys = count.get(key(l, i))!;
        return ys.filter(y => Math.abs(y - l.y) < heights[i] * 0.012).length >= 3;
      }));
      for (const l of edge(p, i)) if (l.s.length < 70 && [...drop].some(d => d !== l && Math.abs(d.y - l.y) < 3)) drop.add(l);
      return p.filter(l => !drop.has(l));
    }),
  };
}

const PARTICLE = /^(은|는|이|가|을|를|에|의|로|도|와|과|만|고|며|다|요|서|게|지|면|들|께|야|나|까|던|된|한|할|해|했|하|되|였|었|았|습니다|니다|에서|에게|으로|부터|까지|처럼|보다|이다|있다|했다|한다|된다)[.,!?"”’]*$/;

export interface Assembled { blocks: Block[]; lineBlock: Map<Line, number>; offset: number | null }

export function assemble(raw: Line[][], heights: number[]): Assembled {
  const { pages, offset } = stripFurniture(raw, heights);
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
  let split = 0, seen = 0;
  for (let i = 1; i < lines.length; i++) {
    const a = lines[i - 1], b = lines[i]; if (!isBody(a) || !isBody(b)) continue;
    const A = a.s.split(' ').at(-1)!, B = clean(b.s.split(' ')[0]); if (!CJK.test(A.at(-1) || '') || !CJK.test(B[0] || '')) continue;
    seen++; if (/^(은|는|을|를|의|습니다|니다|었다|았다|였다|했다|에서|에게|으로)$/.test(B) || voc.has(clean(A) + B) && !voc.has(clean(A))) split++;
  }
  const charWrap = seen > 0 && split / seen > 0.045;
  const trails = lines.filter(l => l.trail).length / (lines.length || 1), trustTrail = charWrap && trails > 0.15 && trails < 0.9;
  const glue = (a: Line, b: Line): string => {
    const A = a.s.split(' ').at(-1)!, B = b.s.split(' ')[0], cb = clean(B), ca = clean(A);
    if (/[A-Za-z]-$/.test(A) && /^[a-z]/.test(B)) { const j = ca.replace(/-$/, '') + cb; return voc.has(ca + cb) && !voc.has(j) ? '' : '\b'; }
    if (!CJK.test(A.at(-1)!) || !CJK.test(B[0])) return /[A-Za-z0-9]$/.test(A) && CJK.test(B[0]) && charWrap && PARTICLE.test(B) ? '' : ' ';
    if (/[\u3040-\u30ff\u4e00-\u9fff]$/.test(A) && /^[\u3040-\u30ff\u4e00-\u9fff]/.test(B)) return '';
    if (!charWrap && /^(하[여였]|하다|되[어었]|되다|습니다|입니다)/.test(cb) && !/[을를은는이가게도지히고야면로]$/.test(ca)) return '';
    if (!charWrap) return !voc.has(ca) && (voc.has(ca + cb) || /^(하[여였고는지면기]|하다|되[어었고는지면]|되다|습니다|입니다|었|았|였|는|을|를|의$)/.test(cb)) ? '' : ' ';
    if (trustTrail) return a.trail ? ' ' : '';
    if (/[.,!?…]$/.test(A)) return ' ';
    const J = voc.get(ca + cb) || 0, vA = voc.get(ca) || 0, vB = voc.get(cb) || 0;
    if (J && (!vA || !vB || J > Math.min(vA, vB))) return '';
    if (PARTICLE.test(B) && !vB) return '';
    if (/^(은|는|을|를|의|습니다|니다|었다|았다|였다)$/.test(cb)) return '';
    if (!vA && !vB) return ca.length === 1 || cb.length === 1 ? '' : ' ';
    return vA ? ' ' : ca.length === 1 && !/^[그이저한두세네더안못또곧꼭잘다큰새헌온참즉각약등수것때뿐채중뒤앞옆위속안밖말일집눈손발몸나너내네제왜좀막늘단]$/.test(ca) ? '' : ' ';
  };

  // 인쇄된 차례 쪽
  const tocPg = new Set<number>();
  pages.forEach((p, i) => {
    const n = p.filter(l => TOC_LINE.test(l.s)).length, t = p.some(l => isTocTitle(l.s));
    if (i < pages.length * 0.3 + 3 && ((t && n >= 2) || (n >= 4 && n >= p.length * 0.4 && (tocPg.has(i - 1) || p.some(l => /[.·…]{3,}/.test(l.s)))))) tocPg.add(i);
  });
  const printed = new Set<string>();
  for (const i of tocPg) for (const l of pages[i]) if (TOC_LINE.test(l.s)) { const k = norm(l.s.replace(/(?:[.·…․‥]\s*)*\s*\d+\s*$/, '')); if (k.length >= 3) printed.add(k); }

  // 쪽 아래 작은 글씨 = 각주
  const notes = new Set<Line>();
  for (const p of pages) for (const c of [0, 1, 2]) {
    const q = p.filter(l => l.col === c); let i = q.length - 1;
    while (i >= 0 && q[i].z < body * 0.9 && !tocPg.has(q[i].pg)) i--;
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

  const blocks: Block[] = [], lineBlock = new Map<Line, number>();
  let cur: { b: Block; ls: Line[] } | null = null, hold: { b: Block; ls: Line[] }[] = [], prev: Line | null = null, note: { b: Block; ls: Line[] } | null = null;
  const emit = (x: { b: Block; ls: Line[] }) => { x.b.s = x.b.s.trim(); if (!x.b.s) return; blocks.push(x.b); x.ls.forEach(l => lineBlock.set(l, blocks.length - 1)); };
  const close = () => { if (cur) emit(cur); cur = null; hold.forEach(emit); hold = []; note = null; };
  const add = (c: { b: Block; ls: Line[] }, a: Line, b: Line) => { const g = glue(a, b); c.b.s = g === '\b' ? c.b.s.replace(/-$/, '') + b.s : c.b.s + g + b.s; c.ls.push(b); };
  const tokenW = (s: string) => { let w = 0; for (const ch of s.split(' ')[0]) w += CJK.test(ch) ? 0.95 : 0.5; return w; };
  let headLv = 0;
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    if (notes.has(l)) {
      const p: Line | undefined = note?.ls.at(-1);
      if (note && p && p.pg === l.pg && p.col === l.col && l.y - p.y < lead * 1.3 && !/^(\d{1,3}[).\s]|[*†‡])/.test(l.s)) add(note, p, l);
      else { note = { b: { t: 'note', s: l.s, pg: l.pg }, ls: [l] }; hold.push(note); }
      continue;
    }
    if (tocPg.has(l.pg)) { close(); emit({ b: { t: 'toc', s: l.s.replace(/(?:[.·…․‥]\s*){3,}/, ' … '), pg: l.pg }, ls: [l] }); prev = null; continue; }
    if (isBreak(l.s)) { close(); emit({ b: { t: 'break', s: l.s, pg: l.pg }, ls: [l] }); prev = null; continue; }
    const h = head(i);
    if (h) {
      if (cur && cur.b.t === 'h' && prev && prev.pg === l.pg && Math.abs(prev.z - l.z) < 1 && l.y - prev.y < l.z * 2.3 && !(headingLevel(l.s) && headLv)) add(cur, prev, l);
      else { close(); cur = { b: { t: 'h', s: l.s, pg: l.pg, lv: h, z: l.z }, ls: [l] }; headLv = headingLevel(l.s); }
      prev = l; continue;
    }
    let brk = !cur || cur.b.t === 'h' || !prev;
    if (!brk && prev) {
      const m = met(l), pm = met(prev), same = prev.pg === l.pg && prev.col === l.col, ind = l.x - m.left, pind = prev.x - pm.left;
      if (Math.abs(l.z - prev.z) > body * 0.12) brk = true;
      else if (same && l.y - prev.y > lead * 1.45) brk = true;
      else if (ind > body * 0.6 && ind < body * 4 && Math.abs(ind - pind) > body * 0.5) brk = true;
      else if (ind > body * 0.6 && cur!.ls.length === 1 && END.test(prev.s)) brk = true;
      else if (pm.right - prev.r > (tokenW(l.s) + 0.6) * body && (END.test(prev.s) || TALK.test(l.s) || pm.right - prev.r > 6 * body)) brk = true;
      else if (TALK.test(l.s) && /^["“「『]/.test(l.s) && END.test(prev.s) && pm.right - prev.r > body * 1.2) brk = true;
    }
    if (brk) { close(); cur = { b: { t: 'p', s: l.s, pg: l.pg }, ls: [l] }; } else add(cur!, prev!, l);
    prev = l;
  }
  close();

  // 크기만으로 잡힌 제목은 크기 순으로 단계 부여
  const zs = [...new Set(blocks.filter(b => b.t === 'h').map(b => b.z!))].sort((a, b) => b - a);
  const known = new Map<number, number>(); for (const b of blocks) if (b.t === 'h' && b.lv! < 9 && !known.has(b.z!)) known.set(b.z!, b.lv!);
  for (const b of blocks) if (b.t === 'h' && b.lv === 9) b.lv = known.get(b.z!) ?? Math.min(4, zs.indexOf(b.z!) + 1);
  return { blocks, lineBlock, offset };
}

/** pdfjs 문서 → Doc */
export async function importPdf(pdf: any, fallback: string, onProgress?: (n: number, of: number) => void): Promise<Doc> {
  const raw: Line[][] = [], hs: number[] = [], warnings: string[] = []; let empty = 0, bad = 0, chars = 0, vert = 0;
  for (let n = 1; n <= pdf.numPages; n++) {
    const page = await pdf.getPage(n), vp = page.getViewport({ scale: 1 }), v = vp.transform, tc = await page.getTextContent();
    const runs: Run[] = [];
    for (const it of tc.items) {
      if (it.str === undefined) continue;
      if (!it.str.trim()) { if (it.str && runs.length) runs.at(-1)!.sp = true; continue; }
      const m = it.transform, a = v[0] * m[0] + v[2] * m[1], b = v[1] * m[0] + v[3] * m[1], c = v[0] * m[2] + v[2] * m[3], d = v[1] * m[2] + v[3] * m[3];
      if (tc.styles?.[it.fontName]?.vertical) vert++;
      if (Math.abs(b) > Math.abs(a) * 0.2) continue; // 회전된 글자(워터마크 등)
      const x = v[0] * m[4] + v[2] * m[5] + v[4], y = v[1] * m[4] + v[3] * m[5] + v[5], z = Math.hypot(c, d);
      if (x < -5 || y < -5 || x > vp.width + 5 || y > vp.height + 5 || z < 1) continue;
      const lead = it.str.match(/^\s+/); if (lead && runs.length) runs.at(-1)!.sp = true;
      const s = it.str.normalize('NFC'); chars += s.length; bad += (s.match(/[\ue000-\uf8ff\ufffd]/g) || []).length;
      runs.push({ s, x, y, w: it.width, z, sp: false });
    }
    const ls = pageLines(runs, vp.width, n - 1); if (ls.reduce((k, l) => k + l.s.length, 0) < 15) empty++;
    raw.push(ls); hs.push(vp.height); page.cleanup(); onProgress?.(n, pdf.numPages);
    if (n % 20 === 0) await new Promise(r => setTimeout(r));
  }
  if (chars < pdf.numPages * 12) throw new Error('SCANNED');
  if (empty > pdf.numPages * 0.2) warnings.push(`글자가 없는 쪽이 ${empty}쪽 있습니다. 그림이나 스캔 이미지라면 '원본 쪽 보기'로 확인하세요.`);
  if (bad > chars * 0.03) warnings.push('글꼴 정보가 깨진 PDF입니다. 일부 글자가 이상하게 보일 수 있습니다.');
  if (vert > 50) warnings.push('세로쓰기 PDF입니다. 문장 순서가 맞지 않을 수 있습니다.');
  const { blocks, lineBlock } = assemble(raw, hs);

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
