import type { Doc } from './core/types.ts';
import { makePlan } from './core/split.ts';
import { addBook, books, type Book } from './db.ts';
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
export async function importFile(file: File, target: number, say: (s: string, p?: number) => void): Promise<{ book: Book; dup: boolean }> {
  const name = file.name.replace(/\.[^.]+$/, '').normalize('NFC'), ext = (file.name.match(/\.([^.]+)$/)?.[1] || '').toLowerCase();
  say('파일을 읽는 중'); const buf = await file.arrayBuffer();
  const id = [...new Uint8Array(await crypto.subtle.digest('SHA-256', buf))].slice(0, 12).map(x => x.toString(16).padStart(2, '0')).join('');
  const old = (await books()).find(b => b.id === id); if (old) return { book: old, dup: true };
  let doc: Doc; const sig = new Uint8Array(buf.slice(0, 5)), isPdf = String.fromCharCode(...sig) === '%PDF-' || ext === 'pdf';
  try {
    if (isPdf) {
      const pdf = await openPdf(buf); const { importPdf } = await import('./core/pdf.ts');
      doc = await importPdf(pdf, name, (n, of) => say(`본문을 읽는 중 ${n}/${of}쪽`, n / of));
      try { doc.cover = (await renderPage(pdf, 1, 360)).toDataURL('image/jpeg', 0.8); } catch { /* 표지 없이 진행 */ }
      await pdf.loadingTask.destroy();
    } else {
      const o = await import('./core/others.ts');
      if (ext === 'epub') doc = o.importEpub(new Uint8Array(buf), name); else if (ext === 'docx') doc = await o.importDocx(buf, name); else if (ext === 'txt') doc = o.importText(buf, name);
      else throw new Error(ext === 'doc' ? '구형 .doc는 .docx나 PDF로 변환한 뒤 넣어 주세요.' : 'PDF, EPUB, DOCX, TXT 파일만 넣을 수 있습니다.');
    }
  } catch (e: any) { throw new Error(ERR[e.message] || ERR[e.name] || e.message || '파일을 읽지 못했습니다.'); }
  say('회차로 나누는 중', 1); const plan = makePlan(doc, 'auto', target);
  const book: Book = { id, title: doc.title, author: doc.author, cover: doc.cover, kind: isPdf ? 'pdf' : ext, pages: doc.pages, chars: plan.episodes.reduce((a, e) => a + e.chars, 0), added: Date.now(), opened: 0, outline: doc.outline, plan, pos: null, read: [], warnings: doc.warnings, file: isPdf };
  await addBook(book, doc.blocks, isPdf ? buf : undefined); return { book, dup: false };
}
