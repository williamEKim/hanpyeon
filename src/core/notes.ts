// 주석 번호(Ref)와 주석 내용(블록)을 잇는다. 확실하지 않으면 잇지 않고 위첨자로만 남긴다.
import type { Block, Ref } from './types.ts';

export const LABEL = /^[\[(〔［（]?\s*(\d{1,4}|[*＊†‡§]{1,4})\s*[\])〕］）]?$/;
/** "12)", "[12]", "12" → "12" */
export const bare = (l: string) => l.replace(/[\s\[\]()〔〕［］（）.]/g, '').replace(/＊/g, '*');
const ENTRY = /^[\[(〔［（]?\s*(\d{1,4}|[*＊†‡§]{1,4})\s*[\])〕］）.]\s*(?=\S)/, LOOSE = /^[\[(〔［（]?\s*(\d{1,4}|[*＊†‡§]{1,4})\s*[\])〕］）.]?\s*(?=\S)/;
export const entryLabel = (b: Block, loose = b.t === 'note') => b.t === 'h' || b.t === 'toc' || b.t === 'break' || b.t === 'img' || b.t === 'code' ? '' : bare(b.s.match(loose ? LOOSE : ENTRY)?.[1] || '');
/** 팝업에 보여줄 때 앞의 번호와 되돌아가기 기호를 뺀다 */
export const noteBody = (s: string, first: boolean) => (first ? s.replace(LOOSE, '') : s).replace(/\s*[↑↩⤴]\ufe0e?\s*$/, '').trim();

interface Hit { b: number; r: Ref; n: string }
export function linkNotes(blocks: Block[], target: (r: Ref) => number | null) {
  const hits: Hit[] = []; blocks.forEach((b, i) => { if (b.t !== 'note') b.r?.forEach(r => hits.push({ b: i, r, n: bare(r.l) })); });
  if (!hits.length) return;
  const label = blocks.map(b => entryLabel(b)), used = new Set<number>();
  // 본문의 "2." 같은 목록과 섞이지 않도록, 끝 위치는 다음 번호·제목·일반 문단 전까지만 잡는다
  const set = (h: Hit, n: number) => { let m = n + 1; const t = blocks[n].t; while (m < blocks.length && m < n + 6 && blocks[m].t === t && !label[m] && (t === 'note' || inList.has(m))) m++; h.r.n = n; h.r.m = m; used.add(n); };

  // 번호가 1씩 이어지는 목록 찾기
  type Group = { at: Map<string, number>; from: number; to: number }; const groups: Group[] = [], inList = new Set<number>();
  { let g: Group | null = null, last = 0;
    blocks.forEach((b, i) => {
      const k = +label[i]; if (b.t === 'note' || !k) { if (b.t === 'h' && g && i - g.to > 6) g = null; return; }
      if (g && k === last + 1 && i - g.to <= 8) { g.at.set(String(k), i); g.to = i; last = k; } else if (!g || k <= 2 || i - g.to > 8) { g = { at: new Map([[String(k), i]]), from: i, to: i }; groups.push(g); last = k; }
    }); }
  const lists = groups.filter(g => g.at.size >= 2); for (const g of lists) for (let i = g.from; i <= g.to; i++) inList.add(i);

  // 1. 파일 안의 링크. 번호까지 같을 때만 믿는다
  const linkedAt: [Hit, number][] = [];
  for (const h of hits) { const n = target(h.r); if (n !== null && n !== h.b && blocks[n]) { label[n] ||= h.n; if (label[n] === h.n) linkedAt.push([h, n]); } }
  for (const [, n] of linkedAt) inList.add(n); for (const [h, n] of linkedAt) set(h, n);
  // 2. 같은 쪽(또는 같은 문단 바로 뒤)의 각주
  for (const h of hits) if (h.r.n === undefined) { for (let i = h.b + 1; i < blocks.length && i < h.b + 60; i++) { const b = blocks[i]; if (b.pg !== undefined && b.pg > (h.r.pg ?? blocks[h.b].pg ?? 0)) break; if (b.t === 'note' && label[i] === h.n && !used.has(i) && (h.r.pg === undefined || b.pg === h.r.pg)) { set(h, i); break; } } }
  // 3. 장 끝이나 책 끝의 목록
  const rest = hits.filter(h => h.r.n === undefined && /^\d+$/.test(h.n)); if (!rest.length || !lists.length) return clean(hits);
  const runs: Hit[][] = []; let prev = Infinity; for (const h of rest) { if (+h.n < prev && (+h.n <= 2 || +h.n < prev - 20)) runs.push([]); runs.at(-1)!.push(h); prev = +h.n; }
  const cover = (r: Hit[], g: Group) => r.filter(h => g.at.has(h.n)).length / r.length;
  const perChapter = runs.length > 1 && lists.some(g => g.from > runs[0].at(-1)!.b && g.from < runs.at(-1)![0].b);
  runs.forEach((r, k) => {
    const end = r.at(-1)!.b, next = runs[k + 1]?.[0].b ?? Infinity;
    const near = lists.filter(g => g.from > end && g.from < next), after = lists.filter(g => g.from > runs.at(-1)!.at(-1)!.b);
    const g = perChapter ? near.find(g => cover(r, g) >= 0.6) : runs.length === 1 ? after.filter(g => cover(r, g) >= 0.6).sort((a, b) => cover(r, b) - cover(r, a))[0] : after.length === runs.length && cover(r, after[k]) >= 0.6 ? after[k] : undefined;
    if (g) for (const h of r) { const n = g.at.get(h.n); if (n !== undefined && n > h.b) set(h, n); }
  });
  clean(hits);
}
const clean = (hits: Hit[]) => { for (const h of hits) { delete h.r.k; delete h.r.pg; } };
/** 본문에서 숨길 각주. 책 끝 목록(일반 문단)은 숨기지 않는다 */
export function hiddenNotes(blocks: Block[]): Set<number> { const s = new Set<number>(); for (const b of blocks) for (const r of b.r || []) if (r.n !== undefined && blocks[r.n]?.t === 'note') for (let i = r.n; i < (r.m ?? r.n + 1); i++) s.add(i); return s; }
