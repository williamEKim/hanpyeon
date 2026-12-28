// PDF의 그리기 명령에서 삽화와 표의 영역을 찾는다. 그림 자체는 저장하지 않고 위치만 기록한다.
export interface Fig { x0: number; y0: number; x1: number; y1: number; k: 'fig' | 'tbl'; id?: string; grid?: boolean; orn?: boolean }
export interface Box { x0: number; y0: number; x1: number; y1: number }
export interface Txt { x: number; y: number; w: number; z: number; s: string }
type Mat = number[];
const mul = (a: Mat, b: Mat): Mat => [a[0] * b[0] + a[2] * b[1], a[1] * b[0] + a[3] * b[1], a[0] * b[2] + a[2] * b[3], a[1] * b[2] + a[3] * b[3], a[0] * b[4] + a[2] * b[5] + a[4], a[1] * b[4] + a[3] * b[5] + a[5]];
const box = (m: Mat, r: ArrayLike<number>): Box => { const xs: number[] = [], ys: number[] = []; for (const [x, y] of [[r[0], r[1]], [r[2], r[1]], [r[0], r[3]], [r[2], r[3]]]) { xs.push(m[0] * x + m[2] * y + m[4]); ys.push(m[1] * x + m[3] * y + m[5]); } return { x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs), y1: Math.max(...ys) }; };
const cut = (a: Box, b: Box): Box => ({ x0: Math.max(a.x0, b.x0), y0: Math.max(a.y0, b.y0), x1: Math.min(a.x1, b.x1), y1: Math.min(a.y1, b.y1) });
const join = <T extends Box>(a: T, b: Box): T => ({ ...a, x0: Math.min(a.x0, b.x0), y0: Math.min(a.y0, b.y0), x1: Math.max(a.x1, b.x1), y1: Math.max(a.y1, b.y1) });
const W = (b: Box) => b.x1 - b.x0, H = (b: Box) => b.y1 - b.y0;
/** 회색이 아닌 색 */
const colour = (c: string) => { if (!/^#[0-9a-f]{6}$/i.test(c)) return c === '#pattern'; const v = [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16)); return Math.max(...v) - Math.min(...v) > 40; };
const CAPTION = /^[\s<\[(]*(그림|표|도표|사진|삽화|Figure|Fig\.|Table|Listing|Chart)\s*[\d<\[(]/i;
const near = (a: Box, b: Box, g: number) => a.x0 - g <= b.x1 && b.x0 - g <= a.x1 && a.y0 - g <= b.y1 && b.y0 - g <= a.y1;
/** 가까운 상자끼리 묶는다 */
function group<T extends Box>(xs: T[], g: number): T[][] {
  const out: { b: Box; m: T[] }[] = [];
  for (const x of [...xs].sort((a, b) => a.y0 - b.y0)) { const hit = out.filter(o => near(o.b, x, g)); if (!hit.length) { out.push({ b: { ...x }, m: [x] }); continue; } const f = hit[0]; f.m.push(x); f.b = join(f.b, x); for (const o of hit.slice(1)) { f.m.push(...o.m); f.b = join(f.b, o.b); out.splice(out.indexOf(o), 1); } }
  return out.map(o => o.m);
}
const bounds = (xs: Box[]): Box => xs.reduce((a, b) => join(a, b));

export function findFigures(ops: { fnArray: number[]; argsArray: any[] }, OPS: Record<string, number>, view: Mat, w: number, h: number, texts: Txt[], turned: Box[] = [], frames: (Box & { style: string })[] = [], orns: Box[] = []): Fig[] {
  const page: Box = { x0: 0, y0: 0, x1: w, y1: h }; let m = view, clip = page, pend = false, fill = '#000000', stack: [Mat, Box, string][] = [];
  const bands: (Box & { style: string })[] = [], images: Fig[] = [], paths: (Box & { hue: boolean })[] = [];
  const O = OPS, isImg = new Set([O.paintImageXObject, O.paintInlineImageXObject, O.paintImageMaskXObject, O.paintImageXObjectRepeat]);
  ops.fnArray.forEach((f, i) => {
    const a = ops.argsArray[i];
    if (f === O.save) stack.push([m, clip, fill]); else if (f === O.restore || f === O.paintFormXObjectEnd) { const s = stack.pop(); if (s) [m, clip, fill] = s; }
    else if (f === O.transform) m = mul(m, a); else if (f === O.paintFormXObjectBegin) { stack.push([m, clip, fill]); if (a?.[0]) m = mul(m, a[0]); if (a?.[1]) clip = cut(clip, box(m, a[1])); }
    else if (f === O.setFillRGBColor) fill = typeof a?.[0] === 'string' ? a[0] : `#${[...a || []].map((v: number) => v.toString(16).padStart(2, '0')).join('')}`; else if (f === O.setFillColorN) fill = '#pattern';
    else if (f === O.clip || f === O.eoClip) pend = true;
    else if (f === O.constructPath) {
      const r = a?.[2]; if (!r || !Number.isFinite(r[0])) { pend = false; return; } const b = box(m, r), op = a[0]; if (pend) { clip = cut(clip, b); pend = false; }
      if (op === O.endPath) return; const fillOnly = op === O.fill || op === O.eoFill;
      { const q = cut(b, clip); if (op !== O.stroke && op !== O.closeStroke && !/^#f[c-f]f[c-f]f[c-f]$/i.test(fill) && W(q) > w * 0.2 && H(q) > 6 && H(q) < h * 0.95 && W(q) < w * 0.98) bands.push({ ...q, style: fill }); } if (fillOnly && /^#f[a-f0-9]f[a-f0-9]f[a-f0-9]$/i.test(fill)) return;
      const c = cut(b, clip); if (c.x1 < c.x0 || c.y1 < c.y0 || W(c) > w * 0.98 && H(c) > h * 0.9) return; paths.push({ ...c, hue: op !== O.stroke && op !== O.closeStroke && colour(fill) });
    } else if (isImg.has(f)) { const b = cut(box(m, [0, 0, 1, 1]), clip); if (W(b) > 1 && H(b) > 1) images.push({ ...b, k: 'fig', id: String(typeof a?.[0] === 'string' ? a[0] : '') }); }
  });
  // 글을 담은 상자: 배경색(줄마다 나눠 칠한 것은 잇는다)과 네 변을 두른 테두리
  for (const x of bands.sort((a, b) => a.y0 - b.y0)) { const p = frames.find(f => f.style === x.style && Math.abs(f.x0 - x.x0) < 2 && Math.abs(f.x1 - x.x1) < 2 && x.y0 - f.y1 < 1.5); if (p) p.y1 = Math.max(p.y1, x.y1); else frames.push(x); }
  const lines = texts.filter(t => t.s.trim()), inside = (b: Box) => lines.filter(t => t.x + t.w / 2 > b.x0 && t.x + t.w / 2 < b.x1 && t.y - t.z * 0.3 > b.y0 && t.y - t.z * 0.3 < b.y1);
  const total = lines.reduce((n, t) => n + t.s.length, 0), share = (b: Box) => total ? inside(b).reduce((n, t) => n + t.s.length, 0) / total : 0;
  const out: Fig[] = [];

  // 1. 삽화와 사진. 조각으로 잘린 그림은 합친다. 글자가 많이 겹치면 배경이나 스캔 쪽이므로 뺀다
  for (const g of group(images.filter(b => W(b) * H(b) > 60), 2)) {
    const b = cut(bounds(g), page), area = W(b) * H(b) / (w * h); if (W(b) < 40 || H(b) < 28 || area < 0.012) continue;
    const n = inside(b).reduce((k, t) => k + t.s.length, 0); if (area > 0.6 ? n > 40 : n > 200 && share(b) > 0.3) continue;
    out.push({ ...b, k: 'fig', id: g.length === 1 ? g[0].id : undefined });
  }
  // 2. 선으로 짜인 표
  const hs: Box[] = [], vs: Box[] = []; const T = 2.2;
  for (const p of paths) { if (H(p) <= T && W(p) > 24) hs.push(p); else if (W(p) <= T && H(p) > 6) vs.push(p); else if (W(p) > 24 && H(p) > 7) { const e = { ...p }; hs.push({ ...e, y1: p.y0 }, { ...e, y0: p.y1 }); vs.push({ ...e, x1: p.x0 }, { ...e, x0: p.x1 }); } }
  for (const g of group([...hs, ...vs], 2)) { const b = bounds(g), side = (e: number, k: 'x0' | 'x1') => g.some(x => W(x) <= T && Math.abs(x[k] - e) < 2.5 && H(x) > H(b) * 0.9), lid = (e: number, k: 'y0' | 'y1') => g.some(x => H(x) <= T && Math.abs(x[k] - e) < 2.5 && W(x) > W(b) * 0.9); if (W(b) > w * 0.2 && H(b) > 8 && side(b.x0, 'x0') && side(b.x1, 'x1') && (lid(b.y0, 'y0') || lid(b.y1, 'y1')) && !frames.some(f => Math.abs(f.x0 - b.x0) < 8 && Math.abs(f.x1 - b.x1) < 8 && f.y0 < b.y1 && b.y0 < f.y1)) frames.push({ ...b, style: 'line' }); }
  const uniq = (v: number[], g: number) => [...v].sort((a, b) => a - b).filter((x, i, a) => !i || x - a[i - 1] > g).length;
  const tables: Fig[] = [];
  /** 줄별로 묶은 글. 글이 뚝 떨어져 있는 줄이 많으면 열이 있는 표다 */
  const rowsOf = (t: Txt[]) => { const ys = new Map<number, Txt[]>(); for (const x of t) { const k = [...ys.keys()].find(k => Math.abs(k - x.y) < x.z * 0.5) ?? x.y; (ys.get(k) || ys.set(k, []).get(k)!).push(x); } return [...ys].sort((a, b) => a[0] - b[0]).map(([y, r]) => { r.sort((p, q) => p.x - q.x); return { y, split: r.some((x, i) => i > 0 && x.x - (r[i - 1].x + r[i - 1].w) > x.z * 0.9), x0: r[0].x, x1: Math.max(...r.map(q => q.x + q.w)), len: r.reduce((n, q) => n + q.s.length, 0) }; }); };
  const columns = (b: Box) => { const r = rowsOf(inside(b)); return r.filter(x => x.split).length >= Math.max(2, r.length * 0.4); };
  for (const g of group([...hs, ...vs], 3)) { // 격자
    const b = bounds(g), H1 = g.filter(x => H(x) <= T && W(x) > W(b) * 0.2), V1 = g.filter(x => W(x) <= T && x.y1 - x.y0 > H(b) * 0.12), rows = uniq(H1.map(x => x.y0), 5), cols = uniq(V1.map(x => x.x0), 5);
    if (W(b) < 60 || H(b) < 24) continue; const t = inside(b); if (t.length < 4) continue;
    if (rows >= 3 && cols >= 3 && !paths.some(p => p.hue && near(b, p, 0) && W(p) * H(p) > 80) && columns(b) && !(share(b) > 0.85 && H(b) > h * 0.7 && rows < 4)) tables.push({ ...b, k: 'tbl', grid: true });
  }
  // 칸마다 따로 그은 선을 한 줄로 잇는다
  const whole: Box[] = []; for (const x of [...hs].sort((a, b) => Math.round(a.y0) - Math.round(b.y0) || a.x0 - b.x0)) { const p = whole.find(q => Math.abs(q.y0 - x.y0) < 1.5 && x.x0 - q.x1 < 3 && q.x0 - x.x1 < 3); if (p) Object.assign(p, join(p, x)); else whole.push({ x0: x.x0, y0: x.y0, x1: x.x1, y1: x.y1 }); }
  const left = whole.filter(x => W(x) > w * 0.25 && !tables.some(t => near(t, x, 1))).sort((a, b) => a.y0 - b.y0), done = new Set<Box>();
  for (const a of left) { // 가로줄만 있는 표: 좌우 끝이 같은 줄이 3개 이상
    if (done.has(a)) continue; const run = [a]; for (const x of left) { const p = run.at(-1)!; if (x.y0 - p.y0 > 4 && x.y0 - p.y0 < h * 0.42 && Math.abs(x.x0 - a.x0) < 5 && Math.abs(x.x1 - a.x1) < 5) { const prose = rowsOf(inside({ ...a, y0: p.y0, y1: x.y1 })).filter(r => !r.split && r.x1 - r.x0 > W(a) * 0.8 && r.len > 24).length; if (prose >= 2) break; run.push(x); } }
    if (run.length < 3) continue; const b = bounds(run), t = inside(b); if (t.length < 4 || !columns(b)) continue; run.forEach(x => done.add(x)); tables.push({ ...b, k: 'tbl' });
  }
  // 3. 선과 도형으로 그린 그림
  const free = paths.filter(p => !tables.some(t => near(t, p, 1)) && !out.some(o => p.x0 >= o.x0 - 2 && p.x1 <= o.x1 + 2 && p.y0 >= o.y0 - 2 && p.y1 <= o.y1 + 2));
  const drawn: Fig[] = [];
  for (const g of group(free, 18)) {
    const b = bounds(g); if (W(b) < 70 || H(b) < 45 || W(b) * H(b) < w * h * 0.02) continue;
    const shapes = g.filter(p => W(p) > 6 && H(p) > 6), kinds = new Set(shapes.map(p => [p.x0, p.y0, p.x1, p.y1].map(v => Math.round(v / 9)).join())).size; if (g.length < 5 || shapes.length < 3) continue;
    if (shapes.filter(p => W(p) < W(b) * 0.9 || H(p) < H(b) * 0.8).length < 3 || kinds < 3) continue; // 글을 둘러싼 테두리 상자
    const t = inside(b), body = t.filter(x => x.w > W(b) * 0.6 && x.s.length > 24).length; if (body > 2 || share(b) > 0.55 && total > 500) continue; // 상자 안의 본문이나 코드
    const mid = shapes.some(p => { const x = (p.x0 + p.x1) / 2, y = (p.y0 + p.y1) / 2; return x > b.x0 + W(b) * 0.2 && x < b.x1 - W(b) * 0.2 && y > b.y0 + H(b) * 0.15 && y < b.y1 - H(b) * 0.15 && W(p) < W(b) * 0.85 && H(p) < H(b) * 0.85; });
    if (!mid && t.length && Math.min(...t.map(x => x.x)) < b.x0 + W(b) * 0.12) continue; // 여러 조각으로 그린 테두리 안의 글이나 코드
    drawn.push({ ...b, k: 'fig' });
  }
  const all = [...out, ...tables, ...drawn].filter((a, i, A) => !A.some((b, j) => j !== i && b.x0 <= a.x0 + 2 && b.x1 >= a.x1 - 2 && b.y0 <= a.y0 + 2 && b.y1 >= a.y1 - 2 && (W(b) * H(b) > W(a) * H(a) || j < i)));
  // 장면 사이의 작은 장식: 가운데에 홀로 놓이고 같은 높이에 글이 없다
  if (lines.length) {
    const L = Math.min(...lines.map(t => t.x)), R = Math.max(...lines.map(t => t.x + t.w)), mid = R - L > w * 0.4 ? (L + R) / 2 : w / 2;
    for (const g of group([...images, ...paths], 6)) { const b = bounds(g); if (W(b) < 5 || W(b) > w * 0.4 || H(b) > h * 0.12 || W(b) < H(b) * 0.4 || Math.abs((b.x0 + b.x1) / 2 - mid) > w * 0.03 || all.some(a => near(a, b, 2)) || lines.some(t => t.y > b.y0 - 2 && t.y - t.z * 0.9 < b.y1 + 2)) continue; orns.push(b); }
  }
  // 축 이름처럼 그림에 붙은 짧은 글자가 잘리지 않게 넓힌다. 그림 설명과 본문 줄은 건드리지 않는다
  const lone = rowsOf(lines), rowLen = (t: Txt) => lone.find(r => Math.abs(r.y - t.y) < t.z * 0.5)?.len ?? 0;
  return all.map(f => {
    let b: Fig = f; const label = (t: Txt) => t.w < W(f) * 0.6 && t.s.length < 32 && !CAPTION.test(t.s) && (rowLen(t) < 60 || inside(f).includes(t));
    for (let pass = 0; pass < 3; pass++) { for (const t of lines) { const c = { x0: t.x, x1: t.x + t.w, y0: t.y - t.z * 0.9, y1: t.y + t.z * 0.25 }; if (label(t) && near(b, c, f.k === 'fig' && !f.id ? 4 : 0)) b = join(b, c); } if (f.k === 'fig' && !f.id) for (const c of turned) if (near(b, c, 10)) b = join(b, c); }
    const cap = lines.filter(t => CAPTION.test(t.s) && t.y - t.z > f.y1 - 4 && t.y - t.z * 0.9 < b.y1).map(t => t.y - t.z); if (cap.length) b = { ...b, y1: Math.max(f.y1, Math.min(...cap)) };
    const m = f.id ? -0.4 : 3; // 사진은 흰 테두리가 남지 않게 딱 맞춘다
    return { ...b, ...cut({ x0: b.x0 - m, y0: b.y0 - m, x1: b.x1 + m, y1: b.y1 + m }, page) };
  });
}
/** 여러 쪽에 같은 자리로 반복되는 그림은 장식이나 로고다 */
/** 같은 크기로 되풀이되는 가운데 그림은 장면을 나누는 장식이다 */
export function markOrnaments(pages: Fig[][], ws: number[], hs: number[]) {
  const c = new Map<string, Fig[]>(); pages.forEach((p, i) => p.forEach(f => { if (f.k === 'fig' && W(f) < ws[i] * 0.45 && H(f) < hs[i] * 0.16 && Math.abs((f.x0 + f.x1) / 2 - ws[i] / 2) < ws[i] * 0.05) { const k = `${Math.round(W(f))}x${Math.round(H(f))}`; (c.get(k) || c.set(k, []).get(k)!).push(f); } }));
  for (const v of c.values()) if (v.length >= 3) v.forEach(f => f.orn = true);
}
export function dropRepeated(pages: Fig[][]): Fig[][] {
  const c = new Map<string, number>(), key = (f: Fig) => [f.k, ...[f.x0, f.y0, f.x1, f.y1].map(v => Math.round(v / 3))].join(); pages.flat().forEach(f => c.set(key(f), (c.get(key(f)) || 0) + 1));
  const lim = Math.max(4, pages.length * 0.03); return pages.map(p => p.filter(f => f.k === 'tbl' || c.get(key(f))! < lim));
}
