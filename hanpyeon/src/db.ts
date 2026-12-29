import type { Block, Mark, Plan } from './core/types.ts';
export interface Book { id: string; title: string; author: string; cover?: string; kind: string; pages: number; chars: number; added: number; opened: number; outline: Mark[]; plan: Plan; pos: { b: number; f: number } | null; read: [number, number][]; warnings: string[]; file: boolean; folder?: string; gone?: number; ver?: number; lang?: 'ko' | 'en' }
let dbp: Promise<IDBDatabase>;
const open = () => dbp ||= new Promise((ok, no) => {
  const r = indexedDB.open('hanpyeon', 2);
  r.onupgradeneeded = () => { for (const s of ['books', 'text', 'files', 'kv', 'snaps']) if (!r.result.objectStoreNames.contains(s)) r.result.createObjectStore(s); };
  r.onsuccess = () => { r.result.onversionchange = () => r.result.close(); ok(r.result); }; r.onerror = () => no(r.error);
});
async function run<T>(stores: string[], mode: IDBTransactionMode, f: (t: IDBTransaction) => IDBRequest<T> | void): Promise<T> {
  const db = await open(); return new Promise((ok, no) => { const t = db.transaction(stores, mode); const r = f(t); t.oncomplete = () => ok(r ? r.result : undefined as T); t.onerror = t.onabort = () => no(t.error); });
}
// gone이 있는 책은 삭제 후 되돌리기를 기다리는 중이라 어디에도 보이지 않는다
const every = () => run<Book[]>(['books'], 'readonly', t => t.objectStore('books').getAll());
export const books = async () => (await every()).filter(b => !b.gone);
/** 여러 권을 한 번에 고친다 */
export const patchBooks = (ids: string[], f: (b: Book) => void) => run(['books'], 'readwrite', t => { const s = t.objectStore('books'); for (const id of ids) { const r = s.get(id); r.onsuccess = () => { const b = r.result as Book | undefined; if (b) { f(b); s.put(b, id); } }; } });
/** 되돌릴 시간이 지난 책을 실제로 지운다. 확인과 삭제를 한 트랜잭션에서 해서, 그사이 되돌리거나 다시 넣은 책은 건드리지 않는다 */
export async function purge(age = 0) {
  const l = (await every()).filter(b => b.gone && Date.now() - b.gone >= age); if (!l.length) return;
  await run(['books', 'text', 'files'], 'readwrite', t => { for (const { id } of l) { const r = t.objectStore('books').get(id); r.onsuccess = () => { if ((r.result as Book | undefined)?.gone) for (const s of ['books', 'text', 'files']) t.objectStore(s).delete(id); }; } });
}
export const getBook = async (id: string) => { const b = await run<Book | undefined>(['books'], 'readonly', t => t.objectStore('books').get(id)); return b?.gone ? undefined : b; };
export const putBook = (b: Book) => run(['books'], 'readwrite', t => { t.objectStore('books').put(b, b.id); });
export const getText = (id: string) => run<Block[] | undefined>(['text'], 'readonly', t => t.objectStore('text').get(id));
export const getFile = (id: string) => run<ArrayBuffer | undefined>(['files'], 'readonly', t => t.objectStore('files').get(id));
export const addBook = (b: Book, blocks: Block[], file?: ArrayBuffer) => run(['books', 'text', 'files'], 'readwrite', t => { t.objectStore('books').put(b, b.id); t.objectStore('text').put(blocks, b.id); if (file) t.objectStore('files').put(file, b.id); });
export interface Snap { key: string; at: number; ids: string[]; buf: ArrayBuffer }
export const kvGet = <T>(k: string) => run<T | undefined>(['kv'], 'readonly', t => t.objectStore('kv').get(k));
export const kvSet = (k: string, v: unknown) => run(['kv'], 'readwrite', t => { v === undefined ? t.objectStore('kv').delete(k) : t.objectStore('kv').put(v, k); });
export const snaps = async () => (await run<Snap[]>(['snaps'], 'readonly', t => t.objectStore('snaps').getAll())).sort((a, b) => a.at - b.at);
export const snapPut = (s: Snap) => run(['snaps'], 'readwrite', t => { t.objectStore('snaps').put(s, s.key); });
export const snapDel = (k: string) => run(['snaps'], 'readwrite', t => { t.objectStore('snaps').delete(k); });
