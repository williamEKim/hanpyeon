import { unzipSync, strFromU8 } from 'fflate';
import type { Block, Doc, Mark, Ref } from './types.ts';
import { LABEL, linkNotes } from './notes.ts';
import { headingLevel, isBreak } from './headings.ts';

const BLOCK = new Set('P,DIV,LI,BLOCKQUOTE,H1,H2,H3,H4,H5,H6,TR,PRE,DT,DD,FIGCAPTION,SECTION,ARTICLE,BODY,UL,OL,TABLE,HR,TBODY,THEAD,ASIDE,HEADER,FOOTER,NAV,FIGURE'.split(','));
/** 그림 파일 머리에서 가로/세로 비를 읽는다. 자리를 미리 잡아 두면 읽던 위치가 흔들리지 않는다 */
export function ratio(u: Uint8Array): number | undefined {
  const d = new DataView(u.buffer, u.byteOffset, u.byteLength); let w = 0, h = 0;
  try {
    if (u[0] === 0x89 && u[1] === 0x50) { w = d.getUint32(16); h = d.getUint32(20); } else if (u[0] === 0x47 && u[1] === 0x49) { w = d.getUint16(6, true); h = d.getUint16(8, true); }
    else if (u[0] === 0xff && u[1] === 0xd8) for (let i = 2; i < u.length - 9;) { if (u[i] !== 0xff) { i++; continue; } const m = u[i + 1]; if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) { h = d.getUint16(i + 5); w = d.getUint16(i + 7); break; } i += m === 0xff || m >= 0xd0 && m <= 0xd9 ? (m === 0xff ? 1 : 2) : 2 + d.getUint16(i + 2); }
  } catch { /* 알 수 없는 형식 */ }
  return w && h ? Math.round(w / h * 100) / 100 : undefined;
}
export const MIME: Record<string, string> = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', gif: 'image/gif', webp: 'image/webp', svg: 'image/svg+xml' };
const usable = (z: Record<string, Uint8Array>, p: string) => { const u = z[p]; if (!u || !MIME[p.split('.').pop()!.toLowerCase()] || u.length < 300) return null; const ar = ratio(u); return ar ? { src: p, ar } : { src: p }; };
/** 저장해 둔 EPUB·DOCX에서 그림 하나를 꺼낸다 */
export function readPicture(buf: ArrayBuffer, path: string): Blob | null { const z = unzipSync(new Uint8Array(buf), { filter: f => f.name === path }), type = MIME[path.split('.').pop()!.toLowerCase()]; return z[path] && type ? new Blob([z[path] as any], { type }) : null; }
const OPEN = '\u{f0002}', SHUT = '\u{f0003}';
/** 문장 속 코드의 시작과 끝 표식을 위치로 바꾼다 */
function unmark(b: Block) {
  let o = '', from = -1, i = 0; const cuts: number[] = [], c: [number, number][] = [];
  for (const ch of b.s) { if (ch === OPEN) { from = o.length; cuts.push(i); } else if (ch === SHUT) { if (from >= 0 && o.slice(from).trim()) { const t = o.slice(from); c.push([from + t.length - t.trimStart().length, from + t.trimEnd().length]); } from = -1; cuts.push(i); } else o += ch; i += ch.length; }
  for (const r of b.r || []) r.a -= cuts.filter(q => q < r.a).length * 2; b.s = o; if (c.length && b.t !== 'h') b.c = c;
}
/** 빈 줄로 나뉜 장면을 표시한다. 문단마다 빈 줄을 넣은 책에서는 뜻이 없으므로 드물 때만 쓴다. 여러 번 되풀이되는 그림은 장식으로 본다 */
export function markScenes(blocks: Block[], blank: Set<Block>) {
  const n = blocks.filter(b => b.t === 'p').length, ok = [...blank].filter(b => b.t === 'p' || b.t === 'quote'); if (ok.length <= Math.max(3, n * 0.12)) ok.forEach(b => b.sc = 2);
  const c = new Map<string, Block[]>(); for (const b of blocks) if (b.t === 'img' && b.src) (c.get(b.src) || c.set(b.src, []).get(b.src)!).push(b); for (const v of c.values()) if (v.length >= 3) v.forEach(b => b.sc = 3);
}
/** HTML에서 글자만 꺼낸다. 스크립트·스타일·링크 동작은 가져오지 않는다. */
export function walkHtml(root: Element, blocks: Block[], ids?: Map<string, number>, prefix = '', picture?: (src: string) => { src: string; ar?: number } | null, blank: Set<Block> = new Set()) {
  let buf = '', kind: Element | null = null; const marks: Ref[] = [];
  // 주석 번호는 글 사이에 표식으로 넣어 두고, 공백 정리가 끝난 뒤 위치로 바꾼다
  const M = /\u{f0000}(\d+)\u{f0001}/u;
  const push = (b: Block) => { let m; while ((m = b.s.match(M))) { const a = b.s.slice(0, m.index!).trimEnd().length; b.s = b.s.slice(0, a) + (a < m.index! ? ' ' : '') + b.s.slice(m.index! + m[0].length); const { k, ...q } = marks[+m[1]]; (b.r ||= []).push(k ? { ...q, a, k } : { ...q, a }); } if (/[\u{f0002}\u{f0003}]/u.test(b.s)) unmark(b); b.s = b.s.trimEnd(); if (b.s) blocks.push(b); };
  let gap = false; let pics: Block[] = []; const settle = () => { if (pics.length) { blocks.push(...pics); pics = []; } };
  const role = (e: Element) => `${e.getAttribute('epub:type') || ''} ${e.getAttribute('role') || ''}`;
  const flush = () => {
    for (const part of buf.split('\n')) {
      const s = part.replace(/\s+/g, ' ').trim(); if (!s) continue;
      const tag = kind?.closest('h1,h2,h3,h4,h5,h6')?.tagName.toUpperCase();
      if (isBreak(s)) blocks.push({ t: 'break', s });
      else if (tag) push({ t: 'h', s, lv: headingLevel(s) || +tag[1] });
      else { const lv = s.length <= 40 ? headingLevel(s) : 0; push(lv && kind && /^(P|DIV)$/i.test(kind.tagName) ? { t: 'h', s, lv } : { t: 'p', s }); }
    }
    buf = ''; settle();
  };
  const go = (n: Node) => {
    if (n.nodeType === 3) { buf += n.textContent!.replace(/\s+/g, ' '); return; }
    if (n.nodeType !== 1) return; const e = n as Element, tag = e.tagName.toUpperCase();
    if (tag === 'IMG' || tag === 'IMAGE') { // 글 중간의 그림은 그 문단이 끝난 뒤에 놓는다. 아이콘 크기는 건너뛴다
      const src = e.getAttribute('src') || e.getAttribute('href') || e.getAttribute('xlink:href') || '', w = parseFloat(e.getAttribute('width') || ''), h = parseFloat(e.getAttribute('height') || '');
      if (src && !/^[a-z]+:/i.test(src) && !(w < 32 || h < 32) && picture) { const p = picture(src); if (p) { pics.push({ t: 'img', s: '', k: 'fig', ...p }); if (!buf.trim()) settle(); } } return;
    }
    if (tag === 'SVG') { e.querySelectorAll('image').forEach(go); return; }
    if (/^(SCRIPT|STYLE|HEAD|RT|RP|TEMPLATE)$/.test(tag)) return;
    if (tag === 'PRE') { // 줄바꿈과 들여쓰기를 그대로 둔다
      flush(); const id = e.getAttribute('id'); if (id && ids) ids.set(`${prefix}#${id}`, blocks.length); if (ids) e.querySelectorAll('[id]').forEach(x => ids.set(`${prefix}#${x.id}`, blocks.length));
      let t = ''; const read = (x: Node) => { if (x.nodeType === 3) t += x.textContent; else if (x.nodeType === 1) { const g = (x as Element).tagName.toUpperCase(); if (g === 'BR') t += '\n'; else if (!/^(SCRIPT|STYLE)$/.test(g)) x.childNodes.forEach(read); } }; e.childNodes.forEach(read);
      const s = t.replace(/\r\n?/g, '\n').replace(/\t/g, '    ').replace(/\u00a0/g, ' ').replace(/[ ]+$/gm, '').replace(/^\n+|\s+$/g, ''); if (s.trim()) blocks.push({ t: 'code', s }); return;
    }
    const isB = BLOCK.has(tag); if (isB) { flush(); kind = e; }
    const id = e.getAttribute('id'); if (id && ids) ids.set(`${prefix}#${id}`, blocks.length);
    if (tag === 'A' || tag === 'SUP') {
      const a = tag === 'A' ? e : e.querySelector('a[href*="#"]'), href = a?.getAttribute('href') || '', l = (e.textContent || '').trim(), up = tag === 'SUP' || !!e.closest('sup') || !!e.querySelector('sup');
      const noteref = /noteref/.test(role(e) + (a ? role(a) : '')), linked = /#/.test(href) && !/^[a-z]+:/i.test(href);
      // 문단 맨 앞의 번호는 주석 목록의 되돌아가기 링크이므로 글자로 둔다
      if (LABEL.test(l) && buf.replace(/\s/g, '') && (noteref || up || linked && /[\])]$/.test(l)) && !(up && !linked && /(\d|(^|[^A-Za-z])(m|cm|mm|km))$/.test(buf))) {
        const [f, h] = href.split('#'); marks.push({ a: 0, l, k: linked ? `${f ? join(prefix, f) : prefix}#${decodeURIComponent(h || '')}` : undefined }); buf += `\u{f0000}${marks.length - 1}\u{f0001}`; if (id && ids) ids.set(`${prefix}#${id}`, blocks.length); return;
      }
    }
    if (tag === 'BR') { buf += '\n'; return; } if (tag === 'HR') { blocks.push({ t: 'break', s: '* * *' }); return; }
    if (tag === 'TD' || tag === 'TH') buf += ' ';
    const from = blocks.length, mark = /^(CODE|KBD|SAMP|TT)$/.test(tag) && !e.querySelector('p,div,br'); if (mark) buf += OPEN; e.childNodes.forEach(go); if (mark) buf += SHUT;
    if (isB) { const empty = /^(P|DIV)$/.test(tag) && blocks.length === from && !buf.trim() && !e.querySelector('img,svg,image,hr,p,div'); flush(); if (empty) gap = true; else if (gap && blocks.length > from) { blank.add(blocks[from]); gap = false; } kind = e.parentElement; }
    if (/(foot|end|rear)notes?\b/.test(role(e)) || /^(foot|end)note-\d+$/.test(id || '')) for (let i = from; i < blocks.length; i++) if (blocks[i].t === 'p') blocks[i].t = 'note';
  };
  go(root); flush();
}
const join = (base: string, rel: string) => { const out: string[] = []; for (const p of (base.replace(/[^/]*$/, '') + decodeURIComponent(rel)).split('/')) p === '..' ? out.pop() : p && p !== '.' && out.push(p); return out.join('/'); };
const b64 = (u: Uint8Array) => { let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000)); return btoa(s); };

export function importEpub(buf: Uint8Array, fallback: string): Doc {
  const z = unzipSync(buf), txt = (p: string) => z[p] ? strFromU8(z[p]) : '';
  if (z['META-INF/rights.xml'] || (z['META-INF/encryption.xml'] && /EncryptedData[\s\S]*?(xhtml|html)/i.test(txt('META-INF/encryption.xml')))) throw new Error('DRM');
  const xml = (s: string) => new DOMParser().parseFromString(s, 'application/xml'), all = (d: Document | Element, n: string) => [...d.getElementsByTagNameNS('*', n)];
  const opfPath = all(xml(txt('META-INF/container.xml')), 'rootfile')[0]?.getAttribute('full-path'); if (!opfPath) throw new Error('EPUB');
  const opf = xml(txt(opfPath)), items = new Map(all(opf, 'item').map(i => [i.getAttribute('id')!, { path: join(opfPath, i.getAttribute('href') || ''), type: i.getAttribute('media-type') || '', prop: i.getAttribute('properties') || '' }]));
  const cid = all(opf, 'meta').find(m => m.getAttribute('name') === 'cover')?.getAttribute('content'), cv = [...items.values()].find(i => i.prop.includes('cover-image')) || (cid ? items.get(cid) : undefined), coverPath = cv?.path;
  const blank = new Set<Block>(), blocks: Block[] = [], ids = new Map<string, number>(), starts = new Map<string, number>();
  for (const r of all(opf, 'itemref')) {
    const it = items.get(r.getAttribute('idref') || ''); if (!it || !z[it.path] || it.prop.includes('nav')) continue;
    starts.set(it.path, blocks.length); const d = new DOMParser().parseFromString(txt(it.path).replace(/<(title|script|style)([^>]*)\/>/gi, ''), 'text/html');
    walkHtml(d.body, blocks, ids, it.path, s => { const p = join(it.path, s.split('#')[0]); return p === coverPath ? null : usable(z, p); }, blank);
  }
  linkNotes(blocks, r => (r.k ? ids.get(r.k) ?? null : null));
  const outline: Mark[] = [], put = (base: string, href: string | null, title: string, lv: number) => {
    if (!href || !title.trim()) return; const [f, h] = href.split('#'), p = join(base, f), b = (h && ids.get(`${p}#${decodeURIComponent(h)}`)) ?? starts.get(p);
    if (b !== undefined && b !== '' && +b < blocks.length) outline.push({ b: +b, title: title.replace(/\s+/g, ' ').trim(), lv });
  };
  const nav = [...items.values()].find(i => i.prop.split(' ').includes('nav')), ncx = [...items.values()].find(i => i.type.includes('ncx'));
  if (nav && z[nav.path]) {
    const d = new DOMParser().parseFromString(txt(nav.path), 'text/html'), root = [...d.querySelectorAll('nav')].find(n => /toc/.test(n.getAttribute('epub:type') || '')) || d.querySelector('nav');
    root?.querySelectorAll('a').forEach(a => { let lv = 0; for (let p: Element | null = a; p && p !== root; p = p.parentElement) if (p.tagName === 'OL') lv++; put(nav.path, a.getAttribute('href'), a.textContent || '', lv || 1); });
  }
  if (!outline.length && ncx) for (const n of all(xml(txt(ncx.path)), 'navPoint')) {
    let lv = 1; for (let p = n.parentElement; p; p = p.parentElement) if (p.localName === 'navPoint') lv++;
    put(ncx.path, all(n, 'content')[0]?.getAttribute('src'), all(n, 'text')[0]?.textContent || '', lv);
  }
  markScenes(blocks, blank); outline.sort((a, b) => a.b - b.b);
  const cover = cv && z[cv.path] && /^image\/(jpeg|png|webp|gif)$/.test(cv.type) ? `data:${cv.type};base64,${b64(z[cv.path])}` : undefined;
  if (!blocks.length) throw new Error('EMPTY');
  return { title: all(opf, 'title')[0]?.textContent?.trim() || fallback, author: all(opf, 'creator').map(c => c.textContent).join(', '), blocks, outline, pages: 0, warnings: [], cover };
}
export async function importDocx(buf: ArrayBuffer, fallback: string): Promise<Doc> {
  // mammoth은 그림을 본문 순서대로 넘기므로, 문서 안의 그림 참조 순서와 짝짓는다
  let n = 0; const z = unzipSync(new Uint8Array(buf), { filter: f => /^word\/(document\.xml|_rels\/document\.xml\.rels|media\/)/.test(f.name) }), xmlOf = (p: string) => z[p] ? strFromU8(z[p]) : '';
  const rels = new Map([...xmlOf('word/_rels/document.xml.rels').matchAll(/<Relationship\b[^>]*>/g)].map(m => [m[0].match(/\bId="([^"]*)"/)?.[1] || '', m[0].match(/\bTarget="([^"]*)"/)?.[1] || ''])), order = [...xmlOf('word/document.xml').matchAll(/<a:blip\b[^>]*r:embed="([^"]+)"|<v:imagedata\b[^>]*r:id="([^"]+)"/g)].map(m => join('word/x', rels.get(m[1] || m[2]) || ''));
  const mammoth: any = await import('mammoth/mammoth.browser.js'); const { value } = await (mammoth.default || mammoth).convertToHtml({ arrayBuffer: buf }, { ignoreEmptyParagraphs: false, styleMap: ['HTML Preformatted', 'HTML 미리 서식이 지정됨', '미리 서식이 지정된 HTML', 'Code', 'Source Code', 'Code Block', '코드'].map(n => `p[style-name='${n}'] => pre:separator('\n')`), convertImage: (mammoth.default || mammoth).images.imgElement(async () => ({ src: `pic${n++}` })) });
  const blocks: Block[] = [], ids = new Map<string, number>(), blank = new Set<Block>(); walkHtml(new DOMParser().parseFromString(value, 'text/html').body, blocks, ids, '', s => n === order.length && order[+s.slice(3)] ? usable(z, order[+s.slice(3)]) : null, blank); markScenes(blocks, blank); linkNotes(blocks, r => (r.k ? ids.get(r.k) ?? null : null));
  if (!blocks.length) throw new Error('EMPTY');
  return { title: fallback, author: '', blocks, outline: [], pages: 0, warnings: [] };
}
export function importText(buf: ArrayBuffer, fallback: string): Doc {
  let s: string; try { s = new TextDecoder('utf-8', { fatal: true }).decode(buf); } catch { s = new TextDecoder('euc-kr').decode(buf); }
  const blocks: Block[] = [], runs = new Map<Block, number>(); let gap = 0;
  for (const x of s.split(/\r?\n/).map(x => x.trim())) { if (!x) { gap++; continue; } const b: Block = isBreak(x) ? { t: 'break', s: x } : headingLevel(x) ? { t: 'h', s: x, lv: headingLevel(x) } : { t: 'p', s: x }; if (blocks.length && b.t === 'p' && blocks.at(-1)!.t === 'p') runs.set(b, gap); gap = 0; blocks.push(b); }
  const v = [...runs.values()].sort((a, b) => a - b), mid = v[v.length >> 1] || 0; markScenes(blocks, new Set([...runs].filter(([, k]) => k > mid).map(([b]) => b)));
  if (!blocks.length) throw new Error('EMPTY'); return { title: fallback, author: '', blocks, outline: [], pages: 0, warnings: [] };
}
