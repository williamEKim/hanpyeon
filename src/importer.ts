import { ANALYZER, type Doc } from './core/types.ts';
import { T } from './i18n/index.ts';
import { makePlan, movePlan, unit } from './core/split.ts';
import { addBook, books, getFile, getText, type Book } from './db.ts';
import { mapper, starter } from './core/remap.ts';
const base = new URL('./pdfjs/', document.baseURI).href;
export async function openPdf(buf: ArrayBuffer, password?: string) {
  const p: any = await import('pdfjs-dist/legacy/build/pdf.min.mjs'); p.GlobalWorkerOptions.workerSrc = base + 'pdf.worker.js';
  return p.getDocument({ data: new Uint8Array(buf.slice(0)), password, cMapUrl: base + 'cmaps/', cMapPacked: true, standardFontDataUrl: base + 'standard_fonts/', wasmUrl: base + 'wasm/', verbosity: 0 }).promise;
}
export async function renderPage(pdf: any, n: number, width: number): Promise<HTMLCanvasElement> {
  const page = await pdf.getPage(n), v = page.getViewport({ scale: 1 }), vp = page.getViewport({ scale: width / v.width }), c = document.createElement('canvas');
  c.width = Math.floor(vp.width); c.height = Math.floor(vp.height); await page.render({ canvas: c, viewport: vp }).promise; page.cleanup(); return c;
}
/** 쪽의 일부만 그린다. box는 쪽 크기에 대한 비율 */
export async function renderPart(pdf: any, n: number, box: [number, number, number, number], width: number): Promise<HTMLCanvasElement> {
  const page = await pdf.getPage(n), v = page.getViewport({ scale: 1 }), bw = (box[2] - box[0]) * v.width, bh = (box[3] - box[1]) * v.height; let scale = width / bw; scale = Math.min(scale, Math.sqrt(9e6 / (bw * bh))); // iOS 캔버스 크기 한도
  const vp = page.getViewport({ scale, offsetX: -box[0] * v.width * scale, offsetY: -box[1] * v.height * scale }), c = document.createElement('canvas'); c.width = Math.max(1, Math.round(bw * scale)); c.height = Math.max(1, Math.round(bh * scale));
  await page.render({ canvas: c, viewport: vp }).promise; page.cleanup(); return c;
}
/** 읽는 속도 계산에 쓸 본문 언어 */
const langOf = (doc: Doc): 'ko' | 'en' => { let k = 0, e = 0; for (const b of doc.blocks) { if (b.t === 'code') continue; k += (b.s.match(/[가-힣]/g) || []).length; e += (b.s.match(/[A-Za-z]/g) || []).length; } return k * 3 > e ? 'ko' : 'en'; };
const err = (k: string): string | undefined => ({
  SCANNED: T.eScan,
  DRM: T.eDrm, PasswordException: T.ePass, InvalidPDFException: T.eBad, EMPTY: T.eEmpty, EPUB: T.eEpub,
} as Record<string, string>)[k];
type Say = (s: string, p?: number) => void;
async function parse(buf: ArrayBuffer, name: string, ext: string, say: Say, cover = true): Promise<{ doc: Doc; pdf: boolean }> {
  const isPdf = String.fromCharCode(...new Uint8Array(buf.slice(0, 5))) === '%PDF-' || ext === 'pdf';
  try {
    if (isPdf) {
      const pdf = await openPdf(buf), OPS = ((await import('pdfjs-dist/legacy/build/pdf.min.mjs')) as any).OPS, { importPdf } = await import('./core/pdf.ts');
      const doc = await importPdf(pdf, name, (n, of) => say(T.readingPage(n, of), n / of), OPS);
      if (cover) try { doc.cover = (await renderPage(pdf, 1, 360)).toDataURL('image/jpeg', 0.8); } catch { /* 표지 없이 진행 */ }
      await pdf.loadingTask.destroy(); return { doc, pdf: true };
    }
    const o = await import('./core/others.ts');
    if (ext === 'epub') return { doc: o.importEpub(new Uint8Array(buf), name), pdf: false }; if (ext === 'docx') return { doc: await o.importDocx(buf, name), pdf: false }; if (ext === 'txt') return { doc: o.importText(buf, name), pdf: false };
    throw new Error(ext === 'doc' ? T.eDoc : T.eType);
  } catch (e: any) { throw new Error(err(e.message) || err(e.name) || e.message || T.eRead); }
}
/** 예전 기본값(5,000자)으로 나눈 영어 책은 영어에 맞는 길이로 바꾼다 */
export const retarget = (t: number, lang?: string) => t === 5000 ? 5000 * unit(lang) : t;
export const outdated = (b: Book) => (b.ver || 1) < ANALYZER && b.kind !== 'txt';
/** 저장해 둔 원본으로 본문을 다시 뽑고, 읽던 위치와 읽은 회차를 새 본문으로 옮긴다 */
export async function reanalyze(b: Book, say: Say, given?: ArrayBuffer, resplit = false): Promise<Book> {
  const buf = given || await getFile(b.id), old = await getText(b.id); if (!buf || !old) throw new Error('NOFILE');
  const { doc, pdf } = await parse(buf, b.title, b.kind, say, false); say(T.moving, 1);
  const map = mapper(old, doc.blocks), end = starter(old, doc.blocks, map), lang = langOf(doc), edited = /manual|llm/.test(b.plan.method) || /manual|llm/.test(b.plan.used);
  // 회차 구성은 사용자가 고른 경우에만 새로 나눈다. 직접 고친 구성은 항상 그대로 옮긴다
  const plan = resplit && !edited ? makePlan(doc, b.plan.method, retarget(b.plan.target, lang), b.plan.depth) : movePlan(b.plan, doc.blocks, end);
  const next: Book = { ...b, pages: doc.pages, outline: doc.outline, plan, chars: plan.episodes.reduce((a, e) => a + e.chars, 0), warnings: doc.warnings, pos: b.pos && map(b.pos.b, b.pos.f), read: b.read.map(([s, e]) => [end(s), end(e)] as [number, number]).filter(([s, e]) => e > s), file: pdf, ver: ANALYZER, lang };
  await addBook(next, doc.blocks, given); return next;
}
export async function importFile(file: File, target: number, say: Say, folder = ''): Promise<{ book: Book; dup: boolean; redone?: boolean }> {
  const name = file.name.replace(/\.[^.]+$/, '').normalize('NFC'), ext = (file.name.match(/\.([^.]+)$/)?.[1] || '').toLowerCase();
  say(T.readingFile); const buf = await file.arrayBuffer();
  const id = [...new Uint8Array(await crypto.subtle.digest('SHA-256', buf))].slice(0, 12).map(x => x.toString(16).padStart(2, '0')).join('');
  const old = (await books()).find(b => b.id === id); if (old) return outdated(old) ? { book: await reanalyze(old, say, buf), dup: true, redone: true } : { book: old, dup: true };
  const { doc, pdf } = await parse(buf, name, ext, say); say(T.splitting, 1); const lang = langOf(doc), plan = makePlan(doc, 'auto', target * unit(lang));
  const book: Book = { id, title: doc.title, author: doc.author, cover: doc.cover, kind: pdf ? 'pdf' : ext, pages: doc.pages, chars: plan.episodes.reduce((a, e) => a + e.chars, 0), added: Date.now(), opened: 0, outline: doc.outline, plan, pos: null, read: [], warnings: doc.warnings, file: pdf, ver: ANALYZER, lang, ...(folder ? { folder } : {}) };
  await addBook(book, doc.blocks, buf); return { book, dup: false }; // 원본을 남겨 두면 나중에 다시 넣지 않고도 다시 분석할 수 있다
}
