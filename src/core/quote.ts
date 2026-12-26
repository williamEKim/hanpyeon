// 인용문 찾기: 본문보다 작은 글씨로 들여 쓴 산문. 조건을 모두 만족할 때만 인용문으로 보고, 애매하면 그대로 둔다.
export interface QLine { s: string; x: number; r: number; y: number; z: number; pg: number; col: number; lead?: string; key?: string }
/** 본문 좌우 끝에서 얼마나 떨어져 있는지 */
export interface Quote { left: number; right: number }
export interface QCtx { body: number; lead: number; notes: Set<any>; skip: (l: QLine, i: number) => boolean; left: (l: QLine) => number; right: (l: QLine) => number; pic: (l: QLine) => boolean }

const MARKED = /^([\[(〔［]?\d{1,3}[)\]〕］.]|\d{1,3}\s|[*＊†‡§※])/, CAPTION = /^[<\[(【〈]?\s*(그림|표|사진|도표|도판|자료|출처|예제|코드|figure|fig\.|table|photo|source|listing|image|chart)\s*[\d.:<\[]/i, BULLET = /^([●■◆○◇□▶▷▪•·\-–*]|\d{1,3}[.)]|[①-⑳]|[가-하][.)]|[a-z][.)])\s/;
const END = /[.!?。…]["”’'」』)\]]*$/;

export function findQuotes(lines: QLine[], c: QCtx): Map<QLine, Quote> {
  const out = new Map<QLine, Quote>(), { body } = c;
  // 각주 번호가 나온 뒤의 쪽 아랫부분은 모두 각주다
  const foot = new Set<QLine>(); let on = false, last = '';
  for (const l of lines) { const k = `${l.pg}|${l.col}`; if (k !== last || !c.notes.has(l)) on = false; last = k; if (c.notes.has(l) && (l.lead || l.key || MARKED.test(l.s))) on = true; if (on) foot.add(l); }
  const small = lines.map((l, i) => l.z < body * 0.91 && l.z > body * 0.6 && !foot.has(l) && !c.skip(l, i));
  const ok: { z: number; left: number }[] = [], maybe: { g: QLine[]; q: Quote }[] = [];
  for (let i = 0; i < lines.length; i++) {
    if (!small[i]) continue;
    const g = [lines[i]]; let j = i, cross = 0;
    for (;;) {
      let k = j + 1; while (k < lines.length && foot.has(lines[k])) k++; // 쪽 아래 각주는 건너뛴다
      const p = lines[j], n = lines[k]; if (!n || !small[k] || Math.abs(n.z - p.z) > body * 0.05) break;
      const same = n.pg === p.pg && n.col === p.col; if (same ? k !== j + 1 || n.y <= p.y || n.y - p.y > c.lead * 1.45 || c.pic(n) : !(n.pg === p.pg + 1 || n.pg === p.pg && n.col > p.col)) break;
      if (!same) cross++; g.push(n); j = k;
    }
    const end = j, a = lines[i - 1], b = lines.slice(end + 1).find(l => !foot.has(l)); i = end;
    if (g.length < 2 || g.length > 40 || cross > 2) continue;
    // 위아래가 본문과 떨어져 있어야 한다
    const near = (p?: QLine, n?: QLine) => !!p && !!n && p.pg === n.pg && p.col === n.col && n.y > p.y && n.y - p.y < c.lead * 1.2; if (near(a, g[0]) || near(g.at(-1), b) || !b) continue;
    const s = g.map(l => l.s), all = s.join(''), letters = (all.match(/\p{L}/gu) || []).length, digits = (all.match(/\d/g) || []).length;
    if (CAPTION.test(s[0]) || letters < 25 || letters < all.replace(/\s/g, '').length * 0.7 || digits > letters * 0.15) continue;
    if (s.filter(t => BULLET.test(t)).length >= Math.max(2, g.length * 0.3) || !s.some(t => END.test(t) || /[.!?]["”’']?\s/.test(t))) continue;
    if ((c.pic(g[0]) || b && c.pic(b)) && g.length <= 3 && !END.test(s.at(-1)!) && !/^["“‘『「]/.test(s[0])) continue; // 그림 설명
    // 왼쪽을 고르게 들여 썼는가. 첫 줄만 더 들어간 것은 문단 들여쓰기다
    const off = g.map(l => l.x - c.left(l)), left = Math.min(...off), right = Math.max(...g.map(l => l.r - c.right(l)));
    if (left < body * 0.45 || off.filter(x => x - left < body * 0.35).length < g.length * 0.5) continue;
    // 산문은 문단 끝을 빼면 줄이 오른쪽까지 찬다. 표나 목록은 들쭉날쭉하다
    const full = g.slice(0, -1).filter((l, k) => right - (l.r - c.right(l)) < body * 2.5 || END.test(s[k])).length; if (full < (g.length - 1) * 0.7 || !g.slice(0, -1).some(l => right - (l.r - c.right(l)) < body * 2.5)) continue;
    const q = { left, right };
    // 쪽 맨 아래에서 끝나는 작은 글씨는 번호 없는 각주일 수도 있어서 미뤄 둔다
    if (c.notes.has(g.at(-1)!)) { maybe.push({ g, q }); continue; }
    g.forEach(l => out.set(l, q)); ok.push({ z: g[0].z, left });
    // 바로 아래 오른쪽에 맞춘 출처 한 줄
    const n = lines[end + 1], p = g.at(-1)!, nn = lines[end + 2];
    if (n && small[end + 1] && n.pg === p.pg && n.col === p.col && Math.abs(n.z - p.z) < body * 0.05 && n.y > p.y && n.y - p.y < c.lead * 2.2 && !c.pic(n) && n.s.length < 60 && !CAPTION.test(n.s) && Math.abs(c.right(n) + right - n.r) < body * 1.5 && n.x - c.left(n) > left + body * 2 && !(nn && small[end + 2] && near(n, nn))) { out.set(n, { left: n.x - c.left(n), right }); i = end + 1; }
  }
  // 같은 책에서 크기와 들여쓰기가 같은 인용문이 두 번 이상 확인됐으면 그것도 인용문이다
  for (const { g, q } of maybe) if (ok.filter(o => Math.abs(o.z - g[0].z) < body * 0.03 && Math.abs(o.left - q.left) < body * 0.2).length >= 2) g.forEach(l => out.set(l, q));
  return out;
}
