// 자동 백업: (1) 앱 안 복사본은 모든 기기에서 자동, (2) 폴더 저장은 지원하는 브라우저에서 자동, (3) 나머지는 정기 알림 후 한 번 눌러 저장
import { T } from './i18n/index.ts';
import { exportAll, save } from './backup.ts';
import { books, kvGet, kvSet, snapDel, snapPut, snaps, type Book } from './db.ts';

export interface AutoState { on: boolean; snapAt: number; snapSig: string; snapCore: string; outAt: number; outSig: string; outCore: string; snooze: number; err: string }
const DEF: AutoState = { on: true, snapAt: 0, snapSig: '', snapCore: '', outAt: 0, outSig: '', outCore: '', snooze: 0, err: '' };
const HOUR = 36e5, DAY = 24 * HOUR, KEEP_SNAPS = 3, KEEP_FILES = 7, NAME = /^hanpyeon-\d{4}-\d{2}-\d{2}(-\d{4})?\.zip$/;
type Dir = any; // File System Access API의 폴더 핸들

export type Os = 'ios' | 'android' | 'windows' | 'mac' | 'linux';
export const os = (): Os => { const u = navigator.userAgent; return /iPhone|iPad|iPod/.test(u) || (/Macintosh/.test(u) && navigator.maxTouchPoints > 1) ? 'ios' : /Android/.test(u) ? 'android' : /Windows/.test(u) ? 'windows' : /Macintosh/.test(u) ? 'mac' : 'linux'; };
export const canFolder = () => typeof (window as any).showDirectoryPicker === 'function';
export const state = async (): Promise<AutoState> => ({ ...DEF, ...(await kvGet<AutoState>('auto') || {}) });
export const patch = async (p: Partial<AutoState>) => { const s = { ...await state(), ...p }; await kvSet('auto', s); return s; };
export const folder = () => kvGet<Dir>('dir');
export const folderOk = async (d?: Dir, ask = false) => { d ||= await folder(); if (!d) return false; const o = { mode: 'readwrite' }; try { return (await d.queryPermission(o)) === 'granted' || (ask && (await d.requestPermission(o)) === 'granted'); } catch { return false; } };

const hash = (s: string) => { let a = 0x811c9dc5, b = 5381; for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 0x01000193); b = Math.imul(b, 33) ^ c; } return (a >>> 0).toString(36) + (b >>> 0).toString(36); };
const core = (l: Book[]) => hash(JSON.stringify(l.map(b => [b.id, b.title, b.author, b.plan, ...(b.folder ? [b.folder] : [])]))), full = (l: Book[]) => hash(JSON.stringify(l.map(b => [b.id, b.title, b.author, b.plan, b.pos, b.read, ...(b.folder ? [b.folder] : [])])));
const p2 = (n: number) => String(n).padStart(2, '0');
export const day = (d = new Date()) => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
/** 회차 구성이나 책 목록이 바뀌면 바로, 읽은 위치만 바뀌면 6시간마다 저장한다 */
const due = (sig: string, c: string, oldSig: string, oldCore: string, at: number) => sig !== oldSig && (c !== oldCore || Date.now() - at > 6 * HOUR);

async function writeFolder(d: Dir, name: string, blob: Blob) {
  const w = await (await d.getFileHandle(name, { create: true })).createWritable(); try { await w.write(blob); await w.close(); } catch (e) { await w.abort?.().catch(() => {}); throw e; }
  const mine: string[] = []; for await (const [n, h] of d.entries()) if (h.kind === 'file' && NAME.test(n)) mine.push(n); // 이 앱이 만든 이름의 파일만 정리한다
  for (const n of mine.sort().slice(0, -KEEP_FILES)) await d.removeEntry(n);
}
let running: Promise<void> | null = null;
export const run = (force = false): Promise<void> => running ||= work(force).finally(() => { running = null; });
async function work(force: boolean) {
  const s = await state(); if (!s.on && !force) return;
  const l = await books(); if (!l.length) return; // 빈 서재로 기존 백업을 덮지 않는다
  const sig = full(l), c = core(l), d = await folder(), wantSnap = force || due(sig, c, s.snapSig, s.snapCore, s.snapAt), wantOut = d && await folderOk(d) && (force || due(sig, c, s.outSig, s.outCore, s.outAt));
  if (!wantSnap && !wantOut) return;
  try {
    const blob = await exportAll(false), old = await snaps(), now = new Date(), ids = l.map(b => b.id);
    // 책이 줄었으면 같은 날 복사본을 덮지 않고 새로 만든다
    const last = old.at(-1), lost = !!last && last.ids.some(i => !ids.includes(i)), stamp = day(now) + (lost ? `-${p2(now.getHours())}${p2(now.getMinutes())}` : '');
    const key = !lost && last?.key.startsWith(day(now)) ? last.key : stamp;
    await snapPut({ key, at: +now, ids, buf: await blob.arrayBuffer() });
    for (const x of (await snaps()).slice(0, -KEEP_SNAPS)) await snapDel(x.key);
    let p: Partial<AutoState> = { snapAt: +now, snapSig: sig, snapCore: c, err: '' };
    if (wantOut) { await writeFolder(d, `hanpyeon-${key}.zip`, blob); p = { ...p, outAt: +now, outSig: sig, outCore: c }; }
    await patch(p);
  } catch (e: any) { await patch({ err: e?.name === 'QuotaExceededError' ? 'quota' : `fail:${e?.message || ''}` }).catch(() => {}); }
}
export async function pickFolder() { const d = await (window as any).showDirectoryPicker({ id: 'hanpyeon', mode: 'readwrite', startIn: 'documents' }); if (!await folderOk(d, true)) throw new Error(T.folderPerm); await kvSet('dir', d); await run(true); return d; }
export const dropFolder = () => kvSet('dir', undefined);
/** 백업 파일을 앱 밖에 저장했다고 기록한다 */
export async function markOut() { const l = await books(); await patch({ outAt: Date.now(), outSig: full(l), outCore: core(l), snooze: 0 }); }
/** 최신 복사본을 파일로 내보낸다. 미리 만들어 둔 복사본을 쓰므로 공유 창이 바로 열린다 */
export async function saveOut(): Promise<boolean> { const x = (await snaps()).at(-1); if (!x) return false; const ok = await save(new Blob([x.buf], { type: 'application/zip' }), `hanpyeon-${x.key}.zip`); if (ok) await markOut(); return ok; }
export async function notice(): Promise<'permission' | 'save' | null> {
  const s = await state(); if (!s.on || Date.now() < s.snooze) return null; const l = await books(); if (!l.length) return null;
  if (await folder()) return await folderOk() ? null : 'permission';
  if (full(l) === s.outSig || !(await snaps()).length) return null;
  return Date.now() - (s.outAt || Math.min(...l.map(b => b.added))) > (s.outAt ? 7 : 1) * DAY ? 'save' : null;
}
