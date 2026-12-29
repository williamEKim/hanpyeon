// 코드 블록 찾기. 고정폭 글꼴, 테두리·배경 상자, 줄 번호처럼 조판에 남은 단서로 판단하고 애매하면 글로 둔다.
import type { Box } from './figures.ts';

export interface CRun { s: string; x: number; y: number; w: number; z: number; f?: string; sp?: boolean }
export interface CLine { s: string; x: number; r: number; y: number; z: number; pg: number; col: number; rs?: CRun[] }
export interface Frame extends Box { style: string }

const compact = (s: string) => s.replace(/\s/g, '');
/** 글자 폭이 모두 같은 글꼴을 찾는다. 파일에 적힌 글꼴 정보는 틀린 경우가 많아 실제 폭을 잰다 */
export function monoFonts(pages: CRun[][], flagged: Set<string>): Map<string, number> {
  const by = new Map<string, { a: [number, number, number][]; seen: Set<string>; n: number }>(); let total = 0;
  for (const p of pages) for (const r of p) {
    total += compact(r.s).length; if (!r.f || r.s.length < 2 || !/^[\x20-\x7e]+$/.test(r.s) || / {2}/.test(r.s)) continue;
    const e = by.get(r.f) || by.set(r.f, { a: [], seen: new Set(), n: 0 }).get(r.f)!; e.n += r.s.length; if (e.a.length < 6000) e.a.push([r.w / r.s.length / r.z, r.s.length, / /.test(r.s) ? 1 : 0]); if (e.seen.size < 60) for (const c of r.s) e.seen.add(c);
  }
  const out = new Map<string, number>(); let mono = 0;
  for (const [f, e] of by) {
    const solid = e.a.filter(x => !x[2]); if (solid.reduce((n, x) => n + x[1], 0) >= 12) e.a = solid; // 빈칸이 늘어난 조각은 빼고 잰다
    const v = e.a.map(x => x[0]).sort((a, b) => a - b), m = v[v.length >> 1]; if (m < 0.4 || m > 0.78) continue;
    const near = e.a.reduce((n, [x, k]) => n + (Math.abs(x - m) < m * 0.02 ? k : 0), 0) / e.a.reduce((n, x) => n + x[1], 0), s = [...e.seen].join('');
    const mixed = /[iljtfr.,:;'|!()]/.test(s) && /[mwMWABCDGHNOQU@%]/.test(s); // 숫자만 있는 글꼴은 원래 폭이 같다
    if (near > 0.9 && (e.a.length >= 5 && mixed || flagged.has(f) && /[a-z]/i.test(s))) { out.set(f, m); mono += e.n; }
  }
  return mono > total * 0.6 ? new Map() : out; // 책 전체가 고정폭이면 단서가 되지 않는다
}

const CODEY = [/[;{}]\s*(\/[/*].*)?$/, /^\s*[{}\])]+[;,)]*\s*$/, /^\s*([$%#»❯→]|>>>|\.\.\.|C:\\.*>|\w+@[\w-]+[:~ ].*[$#]|\w{2,8}>)\s*\S/, /[=!<>]=|&&|\|\||->|=>|::|\+\+|\+=|-=|<<|>>/, /\w\([^)가-힣]*\)?\s*[;:{]?\s*$/, /^\s*(#\s*(include|define|ifn?def|endif|pragma)|def |class |import |from \S+ import|return\b|public |private |static |const |let |var |function |void |int |char |struct |echo |sudo |SELECT |INSERT |<\/?\w+[ >/])/, /^\s*(\/\/|\/\*|\*\/|--\s)/, /\s--?[a-zA-Z][\w-]*(\s|=|$)/, /^\s*[\w.[\]]+\s*=\s*\S/, /^\s*[~.]{0,2}\/[\w.-]+(\/|\s|$)/];
export const codey = (s: string) => CODEY.some(r => r.test(s));
const share = (a: string[]) => a.length ? a.filter(codey).length / a.length : 0;

/** 쪽의 상자 중 코드를 담은 것. 같은 모양의 상자는 책 전체에서 함께 판단한다(출력만 있는 상자는 혼자서는 알기 어렵다) */
export function codeFrames(frames: Frame[][], pages: CLine[][], mono: Map<string, number>): Frame[][] {
  const inside = (f: Frame, p: CLine[]) => p.filter(l => l.x >= f.x0 - 2 && l.r <= f.x1 + 12 && l.y - l.z * 0.3 > f.y0 && l.y - l.z * 0.3 < f.y1);
  const info = frames.map((fs, i) => fs.map(f => { const ls = inside(f, pages[i]); return { f, n: ls.length, c: share(ls.map(l => l.s)), m: ls.length ? ls.filter(l => monoShare(l, mono) > 0.75).length / ls.length : 0 }; }).filter(x => x.n));
  const st = new Map<string, { n: number; c: number }>(); for (const x of info.flat()) { const s = st.get(x.f.style) || st.set(x.f.style, { n: 0, c: 0 }).get(x.f.style)!; s.n++; if (x.c >= 0.34) s.c++; }
  return info.map(p => p.filter(x => { const s = st.get(x.f.style)!; return x.m >= 0.6 || x.c >= 0.5 && (x.n > 1 || s.c > 1) || s.n >= 4 && s.c / s.n >= 0.4; }).map(x => x.f));
}
/** 줄 번호로 보이는 맨 앞 숫자를 뺀 나머지 */
const headNo = (l: CLine, mono: Map<string, number>): number => { const [a, b] = l.rs || []; if (!a || !/^\s*\d{1,4}\s*$/.test(a.s)) return 0; return !b || a.f !== b.f || a.z < b.z * 0.93 ? (b || !mono.has(a.f!) ? 1 : 0) : 0; };
export function monoShare(l: CLine, mono: Map<string, number>): number {
  let m = 0, n = 0, ko = false; for (const r of (l.rs || []).slice(headNo(l, mono))) { const k = compact(r.s).length; if (mono.has(r.f!)) { m += k; n += k; } else { n += (r.s.match(/[\p{L}\p{N}]/gu) || []).length; ko ||= /[가-힣]/.test(r.s); } }
  return !n || ko && !/^\s*(\d+\s+)?(#|\/\/|\/\*|\$|.*\S\s+(#|\/\/|\/\*|--)\s)/.test(l.s) ? 0 : m / n; // 한글이 섞인 줄은 주석이 아니면 본문이다
}
/** 주소나 메일만 적힌 줄 */
const address = (s: string) => { const t = compact(s); return !/[$;{}]|^#/.test(s) && /^.{0,14}(https?|ftp|git):\/\/\S+$/.test(t) && !/^\S*[a-z]+ -/.test(s) && !/\b(curl|wget|git|open|npm|pip|apt|deb|docker)\b\s/.test(s) || /^\S+@[\w-]+(\.[\w-]+)+$/.test(s); };

export interface Group { ls: CLine[]; s: string }
export interface Ctx { mono: Map<string, number>; frames: Frame[][]; body: number; lead: number; skip: (l: CLine) => boolean; left: (l: CLine) => number; right: (l: CLine) => number }
export function findCode(lines: CLine[], c: Ctx): Map<CLine, Group> {
  const out = new Map<CLine, Group>(); if (!c.mono.size && !c.frames.some(f => f.length)) return out;
  const frameOf = (l: CLine) => c.frames[l.pg]?.find(f => l.x >= f.x0 - 2 && l.y - l.z * 0.3 > f.y0 && l.y - l.z * 0.3 < f.y1 && l.x < f.x1);
  const inf = lines.map(l => ({ f: c.skip(l) ? undefined : frameOf(l), m: !c.skip(l) && l.z < c.body * 1.17 && monoShare(l, c.mono) > 0.88, no: headNo(l, c.mono) ? +l.rs![0].s : 0, sym: !/[\p{L}\p{N}]/u.test(l.s) }));
  const strong = (i: number) => !!inf[i] && (inf[i].m || !!inf[i].f), same = (a: CLine, b: CLine) => a.pg === b.pg && b.y > a.y && (a.col === b.col || !(a.col && b.col) && b.y - a.y < a.z * 1.8 && Math.abs(a.x - b.x) < a.z * 12);
  for (let i = 0; i < lines.length; i++) {
    let s = i; if (!strong(i)) continue;
    // 코드가 빈 줄 번호나 기호로 시작하는 경우
    while (s > 0 && !out.has(lines[s - 1]) && same(lines[s - 1], lines[s]) && inf[s - 1].no && lines[s - 1].rs!.length === 1 && inf[s].no === inf[s - 1].no + 1) s--;
    let j = i;
    for (;;) {
      const p = lines[j], n = lines[j + 1]; if (!n || c.skip(n)) break; const fp = inf[j].f, fn = inf[j + 1].f, sp = p.z * 1.25;
      if (!same(p, n)) { const seq = inf[j].no && inf[j + 1].no === inf[j].no + 1; if (strong(j + 1) && Math.abs(n.z - p.z) < 0.6 && !!fp === !!fn && (n.pg === p.pg + 1 || n.col !== p.col) && (seq || !inf[j + 1].no) && (!fp || fp.style === fn!.style && fp.y1 - p.y < p.z * 1.6 && n.y - fn!.y0 < p.z * 1.8)) { j++; continue; } break; }
      const dy = n.y - p.y, seq = inf[j].no > 0 && inf[j + 1].no === inf[j].no + 1; if (fp !== fn) break;
      if (strong(j + 1) && (fp || seq || dy < sp * 3.2 && !(inf[j + 1].no === 1 && inf[j].no))) { j++; continue; }
      if (!strong(j + 1) && dy < sp * 1.7 && (seq && n.rs!.length === 1 || inf[j + 1].sym && n.s.length < 12 || strong(j + 2) && same(n, lines[j + 2]) && lines[j + 2].y - n.y < sp * 1.3 && dy < sp * 1.3 && /^\s*(\/\/|\/\*|\*|#|--|\S.*\*\/$)/.test(n.s))) { j++; continue; }
      break;
    }
    const g = lines.slice(s, j + 1), l0 = g[0], a = lines[s - 1], b = lines[j + 1], l = g[0], z = g.at(-1)!; i = j;
    const near = (k: number) => !!lines[k] && (address(lines[k].s) || /(https?:|:\/\/\S*|www\.\S*)$/.test(lines[k].s)); if (!inf[s].f && g.every((q, k) => address(q.s) || !/\s/.test(q.s) && /[/.%&=-]/.test(q.s) && !/[;{}$]/.test(q.s) && near(s + k - 1)) && (address(l0.s) || near(s - 1))) continue;
    if (!inf[s].f && !inf[j].f && !inf[s].no) {
      const up = a && same(a, l) ? l.y - a.y : Infinity, dn = b && same(z, b) ? b.y - z.y : Infinity, k = c.lead * 1.22, ind = l.x - c.left(l) > c.body * 0.6 && !(a && Math.abs(a.x - l.x) < 1);
      if ((g.length <= 2 || !g.some(q => codey(q.s))) && !ind && !(up > k && dn > k)) {
        if (a && up <= k && !/[:：]$/.test(a.s) && a.r > c.right(a) - c.body * 5) continue; // 문장 속 코드가 한 줄을 다 차지한 경우
        if (a && up <= k && g.length === 1 && a.s.length > 16 && !/[:：.!?。)\];,]$/.test(a.s)) continue; // 제목이나 그림 설명의 둘째 줄
        if (b && dn <= k && b.x < l.x + 1 && z.r > c.right(z) - c.body * 5) continue;
      }
      if (g.length === 1 && b && dn <= k && b.x > l.x + c.body * 0.6 && !codey(l.s)) continue; // 용어와 설명으로 된 목록
      const t = g.map(q => q.s); if (g.length >= 3 && !t.some(codey) && t.filter(q => /^[A-Z가-힣a-z“"]/.test(q) && q.length > 45 && q.split(' ').length > 6).length > g.length * 0.6) continue; // 고정폭으로 짠 산문
    }
    const str = render(g, c, inf[s].f ? frameOf : undefined); if (!/[\p{L}\p{N}]/u.test(str)) continue; const gr = { ls: g, s: str }; g.forEach(q => out.set(q, gr));
  }
  // 책 전체를 보고 확실한 코드가 몇 군데 이상 있을 때만 쓴다. 소설 속 편지나 화면 글이 코드가 되지 않게 한다
  const gs = [...new Set(out.values())].map(g => g.s.split('\n').filter(sure).length).filter(Boolean), n = gs.reduce((a, b) => a + b, 0); if (!(gs.length >= 3 && n >= 4 || n >= 8)) out.clear();
  return out;
}
const sure = (s: string) => /[;{}]\s*(\/[/*].*)?$/.test(s) && /[=(){}]|^\s*(return|break|continue)\b/.test(s) || /^\s*([$#%→❯]|>>>|\w+@[\w-]+[:~ ].*[$#])\s*[a-z.\/][\w.\/-]*(\s|$)/.test(s) || /[=!]=|&&|\|\||->|::|\+\+|\+=/.test(s) || /\w\([^)가-힣]*\)\s*[;:{]?$/.test(s) || /^\s*(#\s*(include|define|ifn?def|endif)|def \w+\(|class \w+|import [\w.]+$|from \S+ import|(public|private|static|const|let|var|function|void|int|char|struct) \w|sudo |<\/?\w+[ >\/])/.test(s) || /^\s*[\w.[\]]+ = \S/.test(s);
const plain = (s: string) => s.replace(/[\u0000-\u0008\u000b-\u001f\u200b\ufeff\u00ad]/g, '').replace(/[\ufb00-\ufb06]/g, x => x.normalize('NFKC')).replace(/[−‐‑]/g, '-').replace(/[‘’]/g, "'").replace(/ˆ/g, '^').replace(/[˜∼]/g, '~').replace(/\u00a0/g, ' ');
/** 글자의 가로 위치로 들여쓰기와 빈칸을 되살린다 */
function render(g: CLine[], c: Ctx, frameOf?: (l: CLine) => Frame | undefined): string {
  const adv: number[] = []; for (const l of g) for (const r of l.rs || []) if (c.mono.has(r.f!)) adv.push(c.mono.get(r.f!)! * r.z); adv.sort((a, b) => a - b);
  const cw = adv[adv.length >> 1] || g[0].z * 0.5, isMono = adv.length > 0;
  // 줄 번호 떼기
  const nos = g.map(l => { const m = l.rs?.[0]?.s.match(/^\s*(\d{1,4})\s*$/); return m ? +m[1] : 0; }), diff = g.filter(l => headNo(l, c.mono)).length; let step = 0; nos.forEach((n, i) => { if (i && n && n === nos[i - 1] + 1) step++; });
  const rest = g.map(l => (l.rs || []).slice(1).map(r => r.s).join(' ')), strip = g.length === 1 ? diff === 1 && nos[0] > 0 && nos[0] < 3 && codey(rest[0]) : diff >= g.length * 0.6 && step >= (g.length - 1) * 0.6 || g.length >= 4 && step >= (g.length - 1) * 0.8 && share(rest.filter(Boolean)) > 0.4;
  const rows = g.map((l, i) => ({ l, rs: strip && nos[i] ? l.rs!.slice(1) : l.rs || [], base: frameOf?.(l)?.x0 ?? c.left(l) }));
  const wide = Math.max(...rows.map(r => r.l.r)) - Math.min(...rows.map(r => r.l.x));
  const far = (i: number) => (i === 0 || i === rows.length - 1) && rows.length > 1 && rows[i].rs.length > 0 && rows[i].rs[0].x - Math.min(...rows.map(r => r.rs[0]?.x ?? Infinity)) > wide * 0.5 && /^[\w./-]+$/.test(rows[i].l.s); // 오른쪽 끝에 적힌 파일 이름
  const left = Math.min(...rows.filter((r, i) => r.rs.length && !far(i)).map(r => r.rs[0].x - r.base));
  const dys = g.slice(1).map((l, i) => g[i].pg === l.pg && g[i].col === l.col ? l.y - g[i].y : 0).filter(d => d > 0).sort((a, b) => a - b), ls = Math.min(dys[Math.floor(dys.length * 0.3)] || Infinity, g[0].z * 1.7);
  const out: string[] = [];
  rows.forEach(({ l, rs, base }, i) => {
    if (i) { const p = g[i - 1]; if (p.pg === l.pg && p.col === l.col && !(strip && nos[i])) for (let k = Math.min(2, Math.round((l.y - p.y) / ls) - 1); k > 0; k--) out.push(''); }
    let s = '';
    rs.forEach((r, k) => {
      const col = far(i) ? s.length : Math.round((r.x - base - left) / cw), t = plain(r.s), p = rs[k - 1];
      if (!k || isMono) { if (col > s.length) s += ' '.repeat(Math.min(col - s.length, 200)); else if (p && r.x - p.x - p.w > cw * 0.5 && !/\s$/.test(s)) s += ' '; }
      else if (!/\s$/.test(s) && (p.sp || r.x - p.x - p.w > r.z * 0.19)) s += ' ';
      // 한 조각 안에서 빈칸 여러 개가 하나로 줄어든 경우
      const miss = isMono && c.mono.has(r.f!) ? Math.round(r.w / (c.mono.get(r.f!)! * r.z)) - r.s.length : 0; s += miss > 0 && (t.match(/ /g) || []).length === 1 ? t.replace(' ', ' '.repeat(miss + 1)) : t;
    });
    out.push(s.trimEnd());
  });
  while (out.length && !out[0].trim()) out.shift(); while (out.length && !out.at(-1)!.trim()) out.pop(); return out.join('\n').replace(/^(\s*)\.{1,2}\n(\s*\.{1,2}(\n|$)){1,2}/gm, '$1⋮$3');
}
