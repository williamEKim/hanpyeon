import { unzipSync, strFromU8 } from 'fflate';
import type { Block, Doc, Mark, Ref } from './types.ts';
import { LABEL, linkNotes } from './notes.ts';
import { headingLevel, isBreak } from './headings.ts';

const BLOCK = new Set('P,DIV,LI,BLOCKQUOTE,H1,H2,H3,H4,H5,H6,TR,PRE,DT,DD,FIGCAPTION,SECTION,ARTICLE,BODY,UL,OL,TABLE,HR,TBODY,THEAD,ASIDE,HEADER,FOOTER,NAV,FIGURE'.split(','));
/** HTML에서 글자만 꺼낸다. 스크립트·스타일·링크 동작은 가져오지 않는다. */
export function walkHtml(root: Element, blocks: Block[], ids?: Map<string, number>, prefix = '') {
  let buf = '', kind: Element | null = null; const marks: Ref[] = [];
  // 주석 번호는 글 사이에 표식으로 넣어 두고, 공백 정리가 끝난 뒤 위치로 바꾼다
  const M = /\u{f0000}(\d+)\u{f0001}/u;
  const push = (b: Block) => { let m; while ((m = b.s.match(M))) { const a = b.s.slice(0, m.index!).trimEnd().length; b.s = b.s.slice(0, a) + (a < m.index! ? ' ' : '') + b.s.slice(m.index! + m[0].length); const { k, ...q } = marks[+m[1]]; (b.r ||= []).push(k ? { ...q, a, k } : { ...q, a }); } b.s = b.s.trimEnd(); if (b.s) blocks.push(b); };
  const role = (e: Element) => `${e.getAttribute('epub:type') || ''} ${e.getAttribute('role') || ''}`;
  const flush = () => {
    for (const part of buf.split('\n')) {
      const s = part.replace(/\s+/g, ' ').trim(); if (!s) continue;
      const tag = kind?.closest('h1,h2,h3,h4,h5,h6')?.tagName.toUpperCase();
      if (isBreak(s)) blocks.push({ t: 'break', s });
      else if (tag) push({ t: 'h', s, lv: headingLevel(s) || +tag[1] });
      else { const lv = s.length <= 40 ? headingLevel(s) : 0; push(lv && kind && /^(P|DIV)$/i.test(kind.tagName) ? { t: 'h', s, lv } : { t: 'p', s }); }
    }
    buf = '';
  };
  const go = (n: Node) => {
    if (n.nodeType === 3) { buf += n.textContent!.replace(/\s+/g, ' '); return; }
    if (n.nodeType !== 1) return; const e = n as Element, tag = e.tagName.toUpperCase();
    if (/^(SCRIPT|STYLE|HEAD|SVG|RT|RP|TEMPLATE)$/.test(tag)) return;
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
    const from = blocks.length; e.childNodes.forEach(go);
    if (isB) { flush(); kind = e.parentElement; }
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
  const opfPath = all(xml(txt('META-INF/container.xml')), 'rootfile')[0]?.getAttribute('full-path'); if (!opfPath) throw new Error('EPUB 구조를 읽을 수 없습니다.');
  const opf = xml(txt(opfPath)), items = new Map(all(opf, 'item').map(i => [i.getAttribute('id')!, { path: join(opfPath, i.getAttribute('href') || ''), type: i.getAttribute('media-type') || '', prop: i.getAttribute('properties') || '' }]));
  const blocks: Block[] = [], ids = new Map<string, number>(), starts = new Map<string, number>();
  for (const r of all(opf, 'itemref')) {
    const it = items.get(r.getAttribute('idref') || ''); if (!it || !z[it.path] || it.prop.includes('nav')) continue;
    starts.set(it.path, blocks.length); const d = new DOMParser().parseFromString(txt(it.path).replace(/<(title|script|style)([^>]*)\/>/gi, ''), 'text/html');
    walkHtml(d.body, blocks, ids, it.path);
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
  outline.sort((a, b) => a.b - b.b);
  const cid = all(opf, 'meta').find(m => m.getAttribute('name') === 'cover')?.getAttribute('content'), cv = [...items.values()].find(i => i.prop.includes('cover-image')) || (cid ? items.get(cid) : undefined);
  const cover = cv && z[cv.path] && /^image\/(jpeg|png|webp|gif)$/.test(cv.type) ? `data:${cv.type};base64,${b64(z[cv.path])}` : undefined;
  if (!blocks.length) throw new Error('본문 글자를 찾지 못했습니다.');
  return { title: all(opf, 'title')[0]?.textContent?.trim() || fallback, author: all(opf, 'creator').map(c => c.textContent).join(', '), blocks, outline, pages: 0, warnings: [], cover };
}
export async function importDocx(buf: ArrayBuffer, fallback: string): Promise<Doc> {
  const mammoth: any = await import('mammoth/mammoth.browser.js'); const { value } = await (mammoth.default || mammoth).convertToHtml({ arrayBuffer: buf }, { convertImage: (mammoth.default || mammoth).images.imgElement(async () => ({ src: '' })) });
  const blocks: Block[] = [], ids = new Map<string, number>(); walkHtml(new DOMParser().parseFromString(value, 'text/html').body, blocks, ids); linkNotes(blocks, r => (r.k ? ids.get(r.k) ?? null : null));
  if (!blocks.length) throw new Error('본문 글자를 찾지 못했습니다.');
  return { title: fallback, author: '', blocks, outline: [], pages: 0, warnings: [] };
}
export function importText(buf: ArrayBuffer, fallback: string): Doc {
  let s: string; try { s = new TextDecoder('utf-8', { fatal: true }).decode(buf); } catch { s = new TextDecoder('euc-kr').decode(buf); }
  const blocks: Block[] = s.split(/\r?\n/).map(x => x.trim()).filter(Boolean).map(x => isBreak(x) ? { t: 'break', s: x } : headingLevel(x) ? { t: 'h', s: x, lv: headingLevel(x) } : { t: 'p', s: x });
  if (!blocks.length) throw new Error('빈 파일입니다.'); return { title: fallback, author: '', blocks, outline: [], pages: 0, warnings: [] };
}
