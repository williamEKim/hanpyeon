import { ANALYZER, type Doc } from './core/types.ts';
import { makePlan } from './core/split.ts';
import { addBook, books, getFile, getText, type Book } from './db.ts';
import { mapper } from './core/remap.ts';
const base = new URL('./pdfjs/', document.baseURI).href;
export async function openPdf(buf: ArrayBuffer, password?: string) {
  const p: any = await import('pdfjs-dist/legacy/build/pdf.min.mjs'); p.GlobalWorkerOptions.workerSrc = base + 'pdf.worker.js';
  return p.getDocument({ data: new Uint8Array(buf.slice(0)), password, cMapUrl: base + 'cmaps/', cMapPacked: true, standardFontDataUrl: base + 'standard_fonts/', wasmUrl: base + 'wasm/', verbosity: 0 }).promise;
}
export async function renderPage(pdf: any, n: number, width: number): Promise<HTMLCanvasElement> {
  const page = await pdf.getPage(n), v = page.getViewport({ scale: 1 }), vp = page.getViewport({ scale: width / v.width }), c = document.createElement('canvas');
  c.width = Math.floor(vp.width); c.height = Math.floor(vp.height); await page.render({ canvas: c, viewport: vp }).promise; page.cleanup(); return c;
}
const ERR: Record<string, string> = {
  SCANNED: '글자 정보가 없는 스캔 PDF입니다. OCR 프로그램(예: Mac의 ocrmypdf)으로 글자를 입힌 뒤 다시 넣어 주세요.',
  DRM: 'DRM으로 잠긴 전자책은 열 수 없습니다.', PasswordException: '암호가 걸린 PDF입니다. 암호를 푼 파일을 넣어 주세요.', InvalidPDFException: '손상되었거나 PDF가 아닌 파일입니다.',
};
type Say = (s: string, p?: number) => void;
async function parse(buf: ArrayBuffer, name: string, ext: string, say: Say, cover = true): Promise<{ doc: Doc; pdf: boolean }> {
  const isPdf = String.fromCharCode(...new Uint8Array(buf.slice(0, 5))) === '%PDF-' || ext === 'pdf';
  try {
    if (isPdf) {
      const pdf = await openPdf(buf), { importPdf } = await import('./core/pdf.ts');
      const doc = await importPdf(pdf, name, (n, of) => say(`본문을 읽는 중 ${n}/${of}쪽`, n / of));
      if (cover) try { doc.cover = (await renderPage(pdf, 1, 360)).toDataURL('image/jpeg', 0.8); } catch { /* 표지 없이 진행 */ }
      await pdf.loadingTask.destroy(); return { doc, pdf: true };
    }
    const o = await import('./core/others.ts');
    if (ext === 'epub') return { doc: o.importEpub(new Uint8Array(buf), name), pdf: false }; if (ext === 'docx') return { doc: await o.importDocx(buf, name), pdf: false }; if (ext === 'txt') return { doc: o.importText(buf, name), pdf: false };
    throw new Error(ext === 'doc' ? '구형 .doc는 .docx나 PDF로 변환한 뒤 넣어 주세요.' : 'PDF, EPUB, DOCX, TXT 파일만 넣을 수 있습니다.');
  } catch (e: any) { throw new Error(ERR[e.message] || ERR[e.name] || e.message || '파일을 읽지 못했습니다.'); }
}
export const outdated = (b: Book) => (b.ver || 1) < ANALYZER && b.kind !== 'txt';
/** 저장해 둔 원본으로 본문을 다시 뽑고, 읽던 위치와 읽은 회차를 새 본문으로 옮긴다 */
export async function reanalyze(b: Book, say: Say, given?: ArrayBuffer): Promise<Book> {
  const buf = given || await getFile(b.id), old = await getText(b.id); if (!buf || !old) throw new Error('NOFILE');
  const { doc, pdf } = await parse(buf, b.title, b.kind, say, false); say('읽던 위치를 옮기는 중', 1);
  const map = mapper(old, doc.blocks), n = doc.blocks.length, end = (i: number) => i >= old.length ? n : map(i, 0).b;
  const plan = makePlan(doc, /manual|llm/.test(b.plan.method) || /manual|llm/.test(b.plan.used) ? 'auto' : b.plan.method, b.plan.target, b.plan.depth);
  const next: Book = { ...b, pages: doc.pages, outline: doc.outline, plan, chars: plan.episodes.reduce((a, e) => a + e.chars, 0), warnings: doc.warnings, pos: b.pos && map(b.pos.b, b.pos.f), read: b.read.map(([s, e]) => [end(s), end(e)] as [number, number]).filter(([s, e]) => e > s), file: pdf, ver: ANALYZER };
  await addBook(next, doc.blocks, given); return next;
}
export async function importFile(file: File, target: number, say: Say): Promise<{ book: Book; dup: boolean; redone?: boolean }> {
  const name = file.name.replace(/\.[^.]+$/, '').normalize('NFC'), ext = (file.name.match(/\.([^.]+)$/)?.[1] || '').toLowerCase();
  say('파일을 읽는 중'); const buf = await file.arrayBuffer();
  const id = [...new Uint8Array(await crypto.subtle.digest('SHA-256', buf))].slice(0, 12).map(x => x.toString(16).padStart(2, '0')).join('');
  const old = (await books()).find(b => b.id === id); if (old) return outdated(old) ? { book: await reanalyze(old, say, buf), dup: true, redone: true } : { book: old, dup: true };
  const { doc, pdf } = await parse(buf, name, ext, say); say('회차로 나누는 중', 1); const plan = makePlan(doc, 'auto', target);
  const book: Book = { id, title: doc.title, author: doc.author, cover: doc.cover, kind: pdf ? 'pdf' : ext, pages: doc.pages, chars: plan.episodes.reduce((a, e) => a + e.chars, 0), added: Date.now(), opened: 0, outline: doc.outline, plan, pos: null, read: [], warnings: doc.warnings, file: pdf, ver: ANALYZER };
  await addBook(book, doc.blocks, buf); return { book, dup: false }; // 원본을 남겨 두면 나중에 다시 넣지 않고도 다시 분석할 수 있다
}
