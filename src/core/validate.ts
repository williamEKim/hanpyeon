import type { Block, BlockType, Ref, Episode, Mark, Method, Plan } from './types.ts';
import type { Book } from '../db.ts';
// 백업 파일은 외부 입력이므로 모든 값을 검사하고, 아는 항목만 새로 만들어 담는다.
const str = (v: unknown, max = 500) => typeof v === 'string' ? v.slice(0, max) : '';
const num = (v: unknown, d = 0) => typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : d;
const isInt = (v: unknown): v is number => Number.isInteger(v) && (v as number) >= 0;
const arr = (v: unknown): any[] => Array.isArray(v) ? v : [];
const TYPES: BlockType[] = ['p', 'h', 'note', 'toc', 'break'];
const METHODS: Method[] = ['auto', 'outline', 'headings', 'length', 'llm', 'manual'];

export function cleanBlocks(v: unknown): Block[] | null {
  if (!Array.isArray(v) || !v.length) return null; const out: Block[] = [];
  for (const x of v) {
    if (!x || !TYPES.includes(x.t) || typeof x.s !== 'string') return null; // 번호가 밀리므로 하나라도 깨지면 책 전체를 거부
    const b: Block = { t: x.t, s: x.s }; if (isInt(x.pg)) b.pg = x.pg; if (isInt(x.lv)) b.lv = x.lv; if (typeof x.z === 'number') b.z = x.z;
    const r: Ref[] = arr(x.r).filter(q => q && isInt(q.a) && q.a <= x.s.length && typeof q.l === 'string' && q.l && q.l.length <= 12).map(q => ({ a: q.a, l: q.l, ...(isInt(q.n) && isInt(q.m) && q.n < q.m && q.m <= v.length && q.m - q.n <= 12 ? { n: q.n, m: q.m } : {}) })); if (r.length) b.r = r;
    out.push(b);
  }
  return out;
}
export function cleanBook(v: any, blocks: Block[]): Book | null {
  const n = blocks.length, p = v?.plan;
  if (!v || typeof v.id !== 'string' || !/^[0-9a-f]{24}$/.test(v.id) || !Array.isArray(p?.episodes) || !p.episodes.length) return null;
  const episodes: Episode[] = []; let at = 0;
  for (const e of p.episodes) { if (!e || e.start !== at || !isInt(e.end) || e.end <= at || e.end > n) return null; episodes.push({ title: str(e.title, 200) || `${episodes.length + 1}화`, start: e.start, end: e.end, chars: num(e.chars) }); at = e.end; }
  if (at !== n) return null;
  const outline: Mark[] = arr(v.outline).filter(m => m && isInt(m.b) && m.b < n).map(m => ({ b: m.b, title: str(m.title, 200), lv: num(m.lv, 1) }));
  const method: Method = METHODS.includes(p.method) ? p.method : 'manual', used = (METHODS.includes(p.used) && p.used !== 'auto' ? p.used : 'manual') as Plan['used'];
  return {
    id: v.id, title: str(v.title) || '제목 없음', author: str(v.author), kind: /^(pdf|epub|docx|txt)$/.test(v.kind) ? v.kind : 'txt', pages: isInt(v.pages) ? v.pages : 0, chars: num(v.chars), added: num(v.added, Date.now()), opened: num(v.opened),
    ...(typeof v.cover === 'string' && /^data:image\/(jpeg|png|webp|gif);base64,[A-Za-z0-9+/]+={0,2}$/.test(v.cover) ? { cover: v.cover } : {}),
    outline, plan: { method, used, target: Math.min(15000, Math.max(1500, num(p.target, 5000))), depth: isInt(p.depth) ? p.depth : 0, episodes },
    ...(isInt(v.ver) ? { ver: v.ver } : {}),
    pos: v.pos && isInt(v.pos.b) && v.pos.b < n ? { b: v.pos.b, f: Math.min(1, num(v.pos.f)) } : null,
    read: arr(v.read).filter(r => Array.isArray(r) && isInt(r[0]) && isInt(r[1]) && r[0] < r[1] && r[1] <= n).map(r => [r[0], r[1]]), warnings: arr(v.warnings).filter(w => typeof w === 'string').map(w => str(w)), file: false,
  };
}
