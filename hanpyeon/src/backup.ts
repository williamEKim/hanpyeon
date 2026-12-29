import { cleanBlocks, cleanBook } from './core/validate.ts';
import { T } from './i18n/index.ts';
import { zip, unzip, strToU8, strFromU8 } from 'fflate';
import { addBook, books, getFile, getText } from './db.ts';
export async function exportAll(withFiles: boolean): Promise<Blob> {
  const z: Record<string, any> = {}, list = await books(); z['library.json'] = strToU8(JSON.stringify({ app: 'hanpyeon', v: 1, books: list }));
  for (const b of list) { z[`text/${b.id}.json`] = strToU8(JSON.stringify(await getText(b.id))); if (withFiles) { const f = await getFile(b.id); if (f) z[`files/${b.id}`] = [new Uint8Array(f), { level: 0 }]; } }
  return new Promise((ok, no) => zip(z, { level: 6 }, (e, d) => e ? no(e) : ok(new Blob([d as any], { type: 'application/zip' }))));
}
export async function importAll(file: File): Promise<number> {
  const u = new Uint8Array(await file.arrayBuffer()), z = await new Promise<Record<string, Uint8Array>>((ok, no) => unzip(u, (e, d) => e ? no(new Error(T.notBackup)) : ok(d)));
  if (!z['library.json']) throw new Error(T.notBackup); const lib = JSON.parse(strFromU8(z['library.json'])); if (lib.app !== 'hanpyeon' || !Array.isArray(lib.books)) throw new Error(T.notBackup);
  let n = 0;
  for (const raw of lib.books) {
    const t = z[`text/${raw?.id}.json`]; if (!t) continue;
    let json: unknown; try { json = JSON.parse(strFromU8(t)); } catch { continue; }
    const blocks = cleanBlocks(json), b = blocks && cleanBook(raw, blocks); if (!b) continue; // 형식이 깨진 책은 건너뛴다
    const f = z[`files/${b.id}`] ?? (await getFile(b.id).then(x => x && new Uint8Array(x)));
    await addBook({ ...b, file: !!f && b.kind === 'pdf' }, blocks, f ? f.slice().buffer as ArrayBuffer : undefined); n++;
  }
  if (lib.books.length && !n) throw new Error(T.noBooksInBackup);
  return n;
}
/** 저장했으면 true, 사용자가 취소했으면 false */
export async function save(blob: Blob, name: string): Promise<boolean> {
  const f = new File([blob], name, { type: blob.type });
  if (/iP(hone|ad)/.test(navigator.userAgent) && navigator.canShare?.({ files: [f] })) { try { await navigator.share({ files: [f] }); return true; } catch (e: any) { if (e.name === 'AbortError') return false; } }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); return true;
}
