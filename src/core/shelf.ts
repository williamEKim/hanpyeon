// 서재 정렬과 폴더. 폴더는 책에 적힌 이름일 뿐이라서 책이 모두 빠지면 저절로 사라진다.
export interface Item { id: string; title: string; folder?: string; opened: number }
export const FOLDER_MAX = 40;
const order = new Intl.Collator('ko', { numeric: true, sensitivity: 'base' }).compare; // 듄 2부가 듄 10부보다 앞에 온다
export const byTitle = (a: { title: string }, b: { title: string }) => order(a.title, b.title);
export const cleanName = (s: string) => s.normalize('NFC').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, FOLDER_MAX).trim();
export const folders = (l: Item[]) => [...new Set(l.map(b => b.folder).filter(Boolean) as string[])].sort(order);
/** 탭 0 제목순, 1 최근 읽은 순, 2 완독. 첫 탭에서만 폴더 안의 책을 숨긴다 */
export function shown<B extends Item>(all: B[], dir: string, tab: number, done: (b: B) => boolean): B[] {
  const l = dir ? all.filter(b => b.folder === dir) : all;
  if (tab === 1) return l.filter(b => b.opened).sort((a, b) => b.opened - a.opened);
  return (tab === 2 ? l.filter(done) : l.filter(b => dir || !b.folder)).sort(byTitle);
}
/** 0 없음, 1 일부, 2 모두 */
export const state = (ids: string[], sel: Set<string>) => { const n = ids.filter(i => sel.has(i)).length; return !n ? 0 : n === ids.length ? 2 : 1; };
export function flip(ids: string[], sel: Set<string>) { const on = state(ids, sel) === 2; ids.forEach(i => on ? sel.delete(i) : sel.add(i)); }
/** 이미 있는 폴더와 겹치면 번호를 붙인다. 묻지 않고 만들 때 다른 폴더와 섞이지 않게 한다 */
export function freeName(base: string, used: string[]): string { let n = base; for (let i = 2; used.includes(n); i++) n = `${base.slice(0, FOLDER_MAX - 4).trim()} ${i}`; return n; }
/** 제목의 공통 부분에서 권수를 뗀 폴더 이름 */
export function guess(titles: string[]): string {
  let p = titles[0] || ''; for (const t of titles) while (!t.startsWith(p)) p = p.slice(0, -1);
  const cut = titles.some(t => /[\p{L}\p{N}]/u.test(t[p.length] || '') && /[\p{L}\p{N}]$/u.test(p)); if (cut && /\s/.test(p) ) p = p.replace(/\S+$/, '');
  p = p.replace(/[\s\d([{:;,.·\-–—_~#]+$/u, '').replace(/\s*(제|vol\.?|volume|part|book)$/i, '').replace(/[\s:;,.\-–—_]+$/u, '');
  return p.length > 1 || titles.every(t => t === p || /^[\s\d]/.test(t.slice(p.length))) ? cleanName(p) : '';
}
