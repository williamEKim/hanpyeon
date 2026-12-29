import './style.css';
import { initLang, langChoice, setLang, T } from './i18n/index.ts';
import { ANALYZER, type Block, type Method, type Plan, type Ref } from './core/types.ts';
import { headingMarks, makePlan, mergeUp, parseLlm, prompts, rename, splitAt, unit } from './core/split.ts';
import { books, getBook, getFile, getText, patchBooks, purge, putBook, type Book } from './db.ts';
import type { Episode } from './core/types.ts';
import { importFile, openPdf, outdated, reanalyze, renderPage, renderPart, retarget } from './importer.ts';
import { hiddenNotes, noteBody } from './core/notes.ts';
import { exportAll, importAll, save } from './backup.ts';
import * as auto from './auto.ts';
import { byTitle, cleanName, flip, folders, FOLDER_MAX, freeName, guess, shown, state } from './core/shelf.ts';
import { canListen, listener, offsetIn, rangeIn, voices } from './listen.ts';
import { ink, LEVELS, PAPER, pick as inkOf } from './core/ink.ts';
import { snaps } from './db.ts';
import { fitViewport } from './viewport.ts';
import { installed, onInstallChange, promptInstall, splitStorage, way } from './install.ts';
declare const __VERSION__: string;

/* ---------- 작은 도구 ---------- */
type Kid = Node | string | number | null | undefined | false;
type Kids = Kid | Kids[];
function h(tag: string, props: Record<string, any> = {}, ...kids: Kids[]): HTMLElement {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) { if (v == null || v === false) continue; if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (k === 'class') e.className = v; else if (k === 'style') e.style.cssText = v; else if (k in e && k !== 'list') (e as any)[k] = v; else e.setAttribute(k, v === true ? '' : v); }
  e.append(...(kids.flat(Infinity as 1) as Kid[]).filter(k => k != null && k !== false).map(k => typeof k === 'number' ? String(k) : k as Node | string)); return e;
}
const P: Record<string, string> = {
  phones: 'M4 14v-2a8 8 0 0116 0v2M4 14h4v6H5a1 1 0 01-1-1zM20 14h-4v6h3a1 1 0 001-1z', play: 'M8 5l11 7-11 7z', pause: 'M9 5v14M15 5v14', prevS: 'M18 6l-9 6 9 6zM6 6v12', nextS: 'M6 6l9 6-9 6zM18 6v12',
  down: 'M6 9l6 6 6-6', folder: 'M3 6h6l2 2h10v11H3z', trash: 'M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13', minus: 'M6 12h12',
  share: 'M12 15V4M8.500 7.500L12 4l3.500 3.500M7 11H5v9h14v-9h-2', dots: 'M6 12h.01M12 12h.01M18 12h.01', add: 'M5 5h14v14H5zM12 9v6M9 12h6',
  copy: 'M9 9h11v11H9zM5 15H4V4h11v1', back: 'M15 5l-7 7 7 7', next: 'M9 5l7 7-7 7', plus: 'M12 5v14M5 12h14', gear: 'M12 9a3 3 0 100 6 3 3 0 000-6zM19 12l2-1.5-2-3.5-2.4 1a7 7 0 00-1.7-1L14.5 4h-5l-.4 3a7 7 0 00-1.7 1L5 7 3 10.500 5 12l-2 1.500L5 17l2.400-1a7 7 0 001.700 1l.4 3h5l.4-3a7 7 0 001.700-1l2.400 1 2-3.500z',
  list: 'M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01', page: 'M6 3h9l4 4v14H6zM15 3v4h4', more: 'M12 6h.01M12 12h.01M12 18h.01', cut: 'M4 12h3M10.500 12h3M17 12h3M8 5l4 4 4-4M8 19l4-4 4 4', check: 'M5 12l5 5 9-10', x: 'M6 6l12 12M18 6L6 18', sort: 'M7 5v14M4 16l3 3 3-3M17 19V5M14 8l3-3 3 3',
};
const icon = (n: string) => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true'); const p = document.createElementNS(s.namespaceURI, 'path'); p.setAttribute('d', P[n]); s.append(p); return s as unknown as Node; };
const ib = (n: string, label: string, onclick: (e: Event) => void, cls = '') => h('button', { class: 'ib ' + cls, 'aria-label': label, title: label, onclick }, icon(n));
const app = document.getElementById('app')!;
const fmt = (n: number) => T.chars(n);
const mins = (n: number, b: Book) => T.mins(Math.max(1, Math.round(n / (b.lang === 'en' ? 1150 : 600))));
let toastT = 0, toastAt = 0;
function toast(s: string, act?: [string, () => void], later?: (() => void) | [string, () => void], ms = 0) { document.querySelector('.toast')?.remove(); const t = h('div', { class: 'toast', role: 'status' }, h('span', {}, s), act && h('button', { onclick: () => { t.remove(); act[1](); } }, act[0]), later && (Array.isArray(later) ? h('button', { onclick: () => { t.remove(); later[1](); } }, later[0]) : h('button', { class: 'lt', onclick: () => { t.remove(); later(); } }, T.later))); document.body.append(t); toastAt = Date.now(); clearTimeout(toastT); if (!act || ms) toastT = window.setTimeout(() => t.remove(), ms || 3500); }
function sheet(title: string, ...body: Kid[]): { close: () => void; el: HTMLElement } {
  const back = document.activeElement as HTMLElement | null, close = () => { w.remove(); document.removeEventListener('keydown', esc); back?.focus?.({ preventScroll: true }); }, esc = (e: KeyboardEvent) => { if (e.key === 'Escape') close(); };
  const el = h('div', { class: 'sheet', role: 'dialog', 'aria-modal': 'true', 'aria-label': title, tabIndex: -1 }, h('div', { class: 'sheet-h' }, h('h2', {}, title), ib('x', T.close, close)), h('div', { class: 'sheet-b' }, ...body));
  // 폼이 아닌 입력칸에서도 키보드의 완료로 저장한다. 한글 조합을 끝내는 엔터는 제외한다
  el.addEventListener('keydown', e => { const i = e.target as HTMLElement; if (e.key === 'Enter' && !e.isComposing && e.keyCode !== 229 && i.matches('input:not([type])') && !i.closest('form')) { e.preventDefault(); el.querySelector<HTMLElement>('.btn.pri')?.click(); } });
  const w = h('div', { class: 'dim', onclick: (e: Event) => { if (e.target === w) close(); } }, el); document.body.append(w); document.addEventListener('keydown', esc); el.focus({ preventScroll: true }); fitSheet(); return { close, el };
}
/** 화면 키보드는 페이지를 줄이지 않고 덮기만 하므로, 실제로 보이는 영역에 맞춰 시트를 올린다 */
function fitSheet() {
  const v = window.visualViewport; if (!v) return;
  for (const w of document.querySelectorAll<HTMLElement>('.dim')) {
    const gap = v.scale > 1.01 ? 0 : Math.round(w.getBoundingClientRect().bottom - v.offsetTop - v.height), kb = gap > 80 ? gap : 0, was = w.style.paddingBottom;
    w.classList.toggle('kb', kb > 0); w.style.paddingBottom = kb ? kb + 'px' : ''; w.style.paddingTop = kb ? Math.max(0, v.offsetTop) + 'px' : '';
    const a = document.activeElement, box = w.querySelector('.sheet-b'); if (!kb || was === w.style.paddingBottom || !a || !box?.contains(a)) continue;
    const r = box.getBoundingClientRect(), low = (a.closest('form') || a).getBoundingClientRect().bottom + 12 - r.bottom; if (low > 0) box.scrollTop += low; // 입력칸과 버튼이 함께 보이게
    const up = r.top + 28 - a.getBoundingClientRect().top; if (up > 0) box.scrollTop -= up;
  }
}
for (const e of ['resize', 'scroll']) window.visualViewport?.addEventListener(e, fitSheet);
function ask(title: string, text: string, ok: string, danger = false): Promise<boolean> { return new Promise(r => { const s = sheet(title, h('p', { class: 'sub' }, text), h('div', { class: 'row2' }, h('button', { class: 'btn', onclick: () => { s.close(); r(false); } }, T.cancel), h('button', { class: 'btn ' + (danger ? 'danger' : 'pri'), onclick: () => { s.close(); r(true); } }, ok))); }); }

/* ---------- 설정 ---------- */
const DEF = { font: 'pretendard', size: 18, lh: 1.85, pad: 22, gap: 0.9, indent: false, just: false, theme: 'dark', target: 5000, desc: false, notes: false, flow: true, ai: false, ink: {} as Record<string, [number, number]>, rate: 1, pitch: 3, calm: false, voice: {} as Record<string, string>, ui: 1 };
const SIZES = [0.9, 1, 1.12, 1.25];
type Cfg = typeof DEF; let cfg: Cfg = { ...DEF };
try { cfg = { ...DEF, ...JSON.parse(localStorage.getItem('cfg') || '{}') }; } catch { /* 기본값 사용 */ }
const setCfg = (p: Partial<Cfg>) => { cfg = { ...cfg, ...p }; try { localStorage.setItem('cfg', JSON.stringify(cfg)); } catch { /* 저장 불가 */ } paint(); };
const FONTS = (): [string, string, string][] => [['pretendard', T.fPre, "'Pretendard Variable',sans-serif"], ['ridi', T.fRidi, "'RIDIBatang',serif"], ['nanum', T.fNanum, "'Nanum Myeongjo Web',serif"], ['sys', T.fSys, "-apple-system,'Apple SD Gothic Neo',sans-serif"]];
const inkIn = (k: string) => inkOf(cfg.ink?.[k]);
const THEMES = (): [string, string, string, string][] => ([['dark', T.thDark], ['black', T.thBlack], ['sepia', T.thSepia], ['light', T.thLight]] as const).map(([k, n]) => [k, n, PAPER[k].bg, ink(k, ...inkIn(k))]);
function paint() { const r = document.documentElement.style, f = FONTS().find(x => x[0] === cfg.font) || FONTS()[0], t = THEMES().find(x => x[0] === cfg.theme) || THEMES()[0], ui = SIZES.includes(cfg.ui) ? cfg.ui : 1; r.fontSize = 16 * ui + 'px'; document.documentElement.classList.toggle('big', ui > 1.1); r.setProperty('--rf', f[2]); r.setProperty('--rs', cfg.size + 'px'); r.setProperty('--rl', String(cfg.lh)); r.setProperty('--rp', cfg.pad + 'px'); r.setProperty('--rg', cfg.gap + 'em'); r.setProperty('--ri', cfg.indent ? '1em' : '0'); r.setProperty('--ra', cfg.just ? 'justify' : 'left'); r.setProperty('--rb', t[2]); r.setProperty('--rc', t[3]); document.documentElement.classList.toggle('night', !/sepia|light/.test(cfg.theme)); r.setProperty('--rn', /sepia|light/.test(cfg.theme) ? '#5b38d6' : '#a590ff'); }
paint();

/* ---------- 읽음 기록: 블록 구간으로 저장해 다시 나눠도 유지된다 ---------- */
const addRead = (r: [number, number][], s: number, e: number): [number, number][] => { const a = [...r, [s, e] as [number, number]].sort((x, y) => x[0] - y[0]), o: [number, number][] = []; for (const x of a) { const l = o.at(-1); if (l && x[0] <= l[1]) l[1] = Math.max(l[1], x[1]); else o.push([...x]); } return o; };
const isRead = (b: Book, e: { start: number; end: number }) => b.read.some(r => r[0] <= e.start && r[1] >= e.end);
const epAt = (p: Plan, b: number) => Math.max(0, p.episodes.findIndex(e => b >= e.start && b < e.end));
const pctRead = (b: Book) => { const t = b.plan.episodes.reduce((a, e) => a + e.chars, 0) || 1; return Math.round(b.plan.episodes.filter(e => isRead(b, e)).reduce((a, e) => a + e.chars, 0) / t * 100); };
/** 분석 중에 남긴 경고 코드를 문장으로 바꾼다. 예전 버전이 저장한 문장은 그대로 보여준다 */
const warning = (w: string): string => { const [k, n] = w.split(':'); return k === 'empty' ? T.wEmpty(+n) : k === 'font' ? T.wFont : k === 'vertical' ? T.wVertical : w; };
// 표지가 없는 책은 제목으로 정한 색을 써서 서로 구분되게 한다
const tint = (t: string) => { let n = 0; for (const c of t) n = (n * 31 + c.codePointAt(0)!) % 9973; return `--h:${(n % 12) * 30}`; };
const cover = (b: Book, cls = '') => h('div', { class: 'cover ' + (b.cover ? '' : 'none ') + cls, style: b.cover ? '' : tint(b.title) }, b.cover ? h('img', { src: b.cover, alt: '', loading: 'lazy' }) : h('span', {}, b.title));
const used = (u: string): string => ({ outline: T.mOutline, headings: T.mHeadings, length: T.mLength, llm: T.mLlm, manual: T.mManual } as Record<string, string>)[u] || u;

/* ---------- 라우터 ---------- */
let leave: (() => void) | null = null, tick = 0; const scrolls = new Map<string, number>(); let lastHash = '', home = '#/'; // home = 마지막으로 본 서재나 폴더
const go = (x: string) => { location.hash = x; };
async function route() {
  leave?.(); leave = null; if (lastHash) scrolls.set(lastHash, scrollY); const cur = location.hash || '#/'; lastHash = cur; const my = ++tick;
  document.querySelectorAll('.dim,.orig').forEach(d => d.remove()); if (Date.now() - toastAt > 1000 && !document.querySelector('.toast button')) document.querySelector('.toast')?.remove();
  const [, v, id, x] = cur.split('/'); let el: HTMLElement | null = null;
  try {
    if (v === 'b' && id) { const b = await getBook(id); if (b) el = x === 'edit' ? await viewEdit(b) : viewBook(b); }
    else if (v === 'r' && id) { const b = await getBook(id), t = b && await getText(id); if (b && t && b.plan.episodes[+x]) { if (my !== tick) return; viewReader(b, t, +x); return; } }
    else if (v === 'f' && id) el = await viewLib(dirOf(cur));
    else if (v === 'settings') el = await viewSettings();
    if (!el) { if (v) { history.replaceState(null, '', '#/'); lastHash = '#/'; } el = await viewLib(); }
  } catch (e: any) { el = h('main', { class: 'pg' }, h('p', { class: 'empty' }, `${T.dbFail} ${e?.message || ''}`)); }
  if (my !== tick || !el) return; document.body.className = ''; app.replaceChildren(el); scrollTo(0, scrolls.get(lastHash) || 0); autoSoon();
  if (el.classList.contains('lib')) { home = lastHash; firstTour(); coach(el); }
}

/* ---------- 서재 ---------- */
const dirOf = (hash: string) => { const [, v, x] = hash.split('/'); if (v !== 'f' || !x) return ''; try { return decodeURIComponent(x); } catch { return ''; } }, dirHash = (d: string) => d ? `#/f/${encodeURIComponent(d)}` : '#/';
const tabAt = new Map<string, number>(), HOLD = 420;
let picking: (() => void) | null = null; // 선택 화면을 닫는 함수
async function viewLib(dir = ''): Promise<HTMLElement | null> {
  const all = await books(); if (dir && !all.some(b => b.folder === dir)) return null;
  const pct = new Map(all.map(b => [b.id, pctRead(b)])), byId = new Map(all.map(b => [b.id, b])), last = [...all].sort((a, b) => b.opened - a.opened).find(b => b.opened && b.pos), dirs = dir ? [] : folders(all);
  let tab = tabAt.get(dir) || 0, sel: Set<string> | null = null;
  const list = () => shown(all, dir, tab, b => pct.get(b.id) === 100), scope = () => (!dir && !tab ? all : list()).map(b => b.id), inside = (d: string) => shown(all, d, 0, () => false);

  /* 칸은 한 번만 만들고 상태만 바꿔서, 고를 때 표지가 깜빡이지 않게 한다 */
  const ring = () => h('span', { class: 'ck', 'aria-hidden': 'true' }), setRing = (e: Element, s: number) => { e.className = 'ck' + (s ? ' f' : ''); e.replaceChildren(...(s ? [icon(s === 2 ? 'check' : 'minus')] : [])); };
  type Cell = { el: HTMLElement; ck: HTMLElement; sub: HTMLElement; ids: string[]; dir?: string };
  const cell = (art: Node, title: string, ids: string[], d?: string): Cell => { const ck = ring(), sub = h('span', { class: 'sub clip' }), el = h('button', { class: 'cell', onclick: () => tap(c) }, art, ck, h('strong', { class: 'clip2' }, title), sub), c: Cell = { el, ck, sub, ids, dir: d }; return c; };
  const books_ = new Map(all.map(b => { const c = cover(b), p = pct.get(b.id)!; if (p && p < 100) c.append(h('i', { class: 'cp', style: `width:${p}%` })); return [b.id, cell(c, b.title, [b.id])] as const; })), folds = dirs.map(d => { const l = inside(d); return cell(h('div', { class: 'cover fold' }, l.slice(0, 4).map(b => b.cover ? h('img', { src: b.cover, alt: '' }) : h('i', { class: 'none', style: tint(b.title) })), Array.from({ length: Math.max(0, 4 - l.length) }, () => h('i'))), d, l.map(b => b.id), d); });
  const cellOf = new Map([...books_.values(), ...folds].map(c => [c.el, c]));
  const tap = (c: Cell) => { if (sel) { flip(c.ids, sel); paint(); } else go(c.dir ? dirHash(c.dir) : `#/b/${c.ids[0]}`); };

  const head = h('header', { class: 'top' }), grid = h('div', { class: 'grid' }), foot = h('div'), chips = h('div', { class: 'chips' }), tip = h('div', { class: 'tip', role: 'status' });
  const master = ring(), count = h('span', { 'aria-live': 'polite' }), allBtn = h('button', { class: 'allb', role: 'checkbox', onclick: () => { flip(scope(), sel!); paint(); } }, master, count);
  const pre = h('div', {}, !dir && [installBar(), redoBar(all)], !dir && last && (() => { const i = epAt(last.plan, last.pos!.b), e = last.plan.episodes[i]; return h('a', { class: 'hero', href: `#/r/${last.id}/${i}` }, cover(last), h('div', { class: 'grow' }, h('strong', { class: 'clip2' }, last.title), h('span', { class: 'sub clip' }, h('b', { class: 'ep' }, `EP.${i + 1}`), ' ' + e.title), h('span', { class: 'go' }, T.resume, icon('next')), h('div', { class: 'bar' }, h('i', { style: `width:${pct.get(last.id)}%` })))); })());
  /** 고른 상태만 다시 그린다 */
  const paint = () => {
    for (const c of cellOf.values()) {
      const s = sel ? state(c.ids, sel) : 0, n = sel && c.dir ? c.ids.filter(i => sel!.has(i)).length : 0, b = byId.get(c.ids[0])!; c.el.classList.toggle('sel', s > 0); setRing(c.ck, s);
      if (sel) { c.el.setAttribute('role', 'checkbox'); c.el.setAttribute('aria-checked', ['false', 'mixed', 'true'][s]); } else { c.el.removeAttribute('role'); c.el.removeAttribute('aria-checked'); }
      c.sub.textContent = c.dir ? n ? T.someOf(n, c.ids.length) : T.books(c.ids.length) : T.cell(b.plan.episodes.length, pct.get(b.id)!) + (tab && !dir && b.folder ? ` · ${b.folder}` : '');
    }
    if (sel) { const s = state(scope(), sel); setRing(master, s); allBtn.setAttribute('aria-checked', ['false', 'mixed', 'true'][s]); allBtn.setAttribute('aria-label', T.pickAll(sel.size)); count.textContent = T.picked(sel.size); }
  };
  const draw = () => {
    root.classList.toggle('picking', !!sel); pre.inert = !!sel;
    head.replaceChildren(...(sel ? [allBtn, h('button', { class: 'btn sm', onclick: () => end() }, T.cancel)] : dir ? [ib('back', T.toLibrary, () => go('#/')), h('h1', { class: 'grow clip' }, dir), ib('more', T.folderMenu, () => folderMenu(dir, all.filter(b => b.folder === dir)))] : [h('h1', { class: 'logo' }, T.app), ib('gear', T.settings, () => go('#/settings')), ...(all.length ? [h('button', { class: 'btn pri sm', onclick: pick }, icon('plus'), T.addBook)] : [])]));
    chips.replaceChildren(...[T.byTitle, T.byRecent, T.finished].map((t, i) => h('button', { class: i === tab ? 'on' : '', 'aria-pressed': String(i === tab), onclick: () => { tab = i; tabAt.set(dir, i); sel?.clear(); draw(); } }, t)));
    const l = list(), c = [...(!dir && !tab ? folds : []), ...l.map(b => books_.get(b.id)!)]; grid.replaceChildren(...(c.length ? c.map(x => x.el) : [h('p', { class: 'empty' }, tab === 1 ? T.noRecent : T.noFinished)]));
    const chosen = () => { const x = all.filter(b => sel!.has(b.id)).sort(byTitle); if (!x.length) toast(T.pickFirst); return x; };
    foot.replaceChildren(...(sel ? [h('nav', { class: 'tabs' }, h('button', { onclick: () => { const x = chosen(); if (x.length) moveSheet(x, dirs.length ? dirs : folders(all), dir); } }, icon('folder'), T.moveTo), h('button', { class: 'red', onclick: async () => { const x = chosen(); if (x.length && await ask(T.delBooks(x.length), names(x), T.del, true)) await remove(x); } }, icon('trash'), T.del))] : []));
    paint();
  };
  const begin = (c: Cell) => { sel = new Set(c.ids); picking = () => end(); flag('nohold', true); document.querySelector('.toast.coach')?.remove(); draw(); }, end = () => { if (!sel) return; sel = null; picking = null; draw(); };
  const root = h('main', { class: 'pg lib' }, head, pre, all.length ? [chips, grid] : h('div', { class: 'empty' }, h('strong', {}, T.emptyTitle), h('p', {}, T.emptyBody, h('br'), T.emptyPrivate), h('button', { class: 'btn pri', onclick: pick }, T.addFirst), h('p', { class: 'sub' }, 'PDF · EPUB · DOCX · TXT')), foot, tip);
  draw(); holdDrag(root, grid, { cell: e => cellOf.get(e), idle: () => !sel, canDrag: c => !dir && !tab && !c.dir, tip: s => { tip.textContent = s; }, begin,
    label: (c, o) => !o ? T.dropOn : o.dir ? T.dropInto(o.dir) : T.dropNew(byId.get(o.ids[0])!.title),
    drop: (c, o) => { flag('nohold', true); const a = byId.get(c.ids[0])!; if (o.dir) moveBooks([a], o.dir); else { const two = [byId.get(o.ids[0])!, a]; moveBooks(two, freeName(guess(two.map(b => b.title)) || T.newFolder, dirs), true); } } });
  leave = () => { picking = null; }; return root;
}
/** 꾹 누르기와 끌기. 누른 채 떠오른 다음 그대로 놓으면 선택, 다른 칸 위에 놓으면 폴더. 떠오르기 전에 움직이면 보통 스크롤이다 */
function holdDrag<C extends { el: HTMLElement; dir?: string }>(root: HTMLElement, grid: HTMLElement, o: { cell: (e: HTMLElement) => C | undefined; idle: () => boolean; canDrag: (c: C) => boolean; tip: (s: string) => void; begin: (c: C) => void; label: (c: C, over: C | null) => string; drop: (c: C, over: C) => void }) {
  let src: C | null = null, up = false, ghost: HTMLElement | null = null, over: C | null = null, t = 0, eat = false, x0 = 0, y0 = 0, x = 0, y = 0, pid = 0, raf = 0;
  const at = (n: Element | null) => { const e = n?.closest<HTMLElement>('.cell'); return e && grid.contains(e) ? o.cell(e) || null : null; };
  const clear = () => { clearTimeout(t); cancelAnimationFrame(raf); ghost?.remove(); src?.el.classList.remove('lift', 'gone'); over?.el.classList.remove('over'); if (up) o.tip(''); src = over = ghost = null; up = false; };
  const move = () => { // 손가락 아래의 칸을 찾는다. 자동 스크롤 중에도 부른다
    if (!ghost || !src) return; ghost.style.transform = `translate(${x - ghost.offsetWidth / 2}px,${y - ghost.offsetHeight * 0.7}px)`;
    const n = at(document.elementFromPoint(x, y)), to = n && n !== src ? n : null; if (to !== over) { over?.el.classList.remove('over'); to?.el.classList.add('over'); over = to; } o.tip(o.label(src, over));
  };
  const roll = () => { const top = 130, bot = innerHeight - 130, v = y < top ? y - top : y > bot ? y - bot : 0; if (v) { scrollBy(0, Math.max(-14, Math.min(14, v / 6))); move(); } raf = requestAnimationFrame(roll); };
  root.addEventListener('pointerdown', e => {
    eat = false; if (src || !e.isPrimary) { clear(); return; } const c = at(e.target as Element); if (!c || e.button || !o.idle() || busy) return;
    src = c; pid = e.pointerId; x = x0 = e.clientX; y = y0 = e.clientY;
    t = window.setTimeout(() => { up = eat = true; c.el.classList.add('lift'); if (e.pointerType === 'mouse') try { c.el.setPointerCapture(pid); } catch { /* 이미 뗐으면 무시 */ } navigator.vibrate?.(10); o.tip(o.canDrag(c) ? T.holdBoth : T.holdPick); }, HOLD);
  });
  root.addEventListener('pointermove', e => {
    if (!src || e.pointerId !== pid) return; x = e.clientX; y = e.clientY; const far = Math.hypot(x - x0, y - y0) > 10; if (!up) { if (far) clear(); return; }
    if (!ghost) { if (!far || !o.canDrag(src)) return; const r = src.el.firstElementChild!.getBoundingClientRect(); ghost = h('div', { class: 'ghost', style: `width:${r.width}px`, 'aria-hidden': 'true' }, src.el.firstElementChild!.cloneNode(true)); root.append(ghost); src.el.classList.remove('lift'); src.el.classList.add('gone'); raf = requestAnimationFrame(roll); }
    move();
  });
  root.addEventListener('pointerup', e => { if (!src || e.pointerId !== pid) return; const c = src, g = ghost, to = over, was = up; clear(); if (!was) return; if (!g) o.begin(c); else if (to) o.drop(c, to); });
  root.addEventListener('pointercancel', clear);
  root.addEventListener('touchmove', e => { if (up && e.cancelable) e.preventDefault(); }, { passive: false });
  root.addEventListener('contextmenu', e => { const c = at(e.target as Element); if (!c) return; e.preventDefault(); if (!src && !eat && o.idle()) o.begin(c); }); // 오른쪽 클릭이나 메뉴 키로도 선택한다
  root.addEventListener('click', e => { if (eat && e.detail) { e.stopPropagation(); e.preventDefault(); } eat = false; }, true);
  root.addEventListener('dragstart', e => e.preventDefault());
}
document.addEventListener('touchstart', () => {}, { passive: true }); // iOS에서 :active(누름 표시)를 켠다
addEventListener('keydown', e => { if (e.key === 'Escape' && picking && !document.querySelector('.dim')) picking(); }, true); // 시트가 열려 있으면 시트만 닫히도록 먼저 확인한다
/** 꾹 누르기는 화면만 봐서는 알기 어려우므로 책이 두 권 이상일 때 한 번 알린다 */
function coach(el: HTMLElement) { if (flag('nohold') || el.querySelectorAll('.grid .cell').length < 2) return; setTimeout(() => { if (!el.isConnected || busy || document.querySelector('.dim,.toast') || el.classList.contains('picking')) return; toast(T.holdTip, [T.gotIt, () => flag('nohold', true)]); document.querySelector('.toast')?.classList.add('coach'); }, 900); }
const names = (l: Book[]) => { const t = l.slice(0, 8).map(b => b.title).join(', '); return `${l.length > 8 ? T.andMore(t, l.length - 8) : t}. ${T.undoSoon}`; };
const UNDO = 7000;
async function remove(l: Book[], then?: () => void) {
  const ids = l.map(b => b.id); await patchBooks(ids, b => { b.gone = Date.now(); }); then ? then() : await route();
  toast(T.deleted(l.length), [T.undo, async () => { await patchBooks(ids, b => { delete b.gone; }); await route(); }], undefined, UNDO); setTimeout(() => purge(UNDO), UNDO + 1000);
}
async function moveBooks(l: Book[], to: string, made = false) {
  const old = new Map(l.map(b => [b.id, b.folder])), ids = l.map(b => b.id), put = (f: (id: string) => string | undefined) => patchBooks(ids, b => { const d = f(b.id); if (d) b.folder = d; else delete b.folder; });
  await put(() => to); await route(); const undo: [string, () => void] = [T.undo, async () => { await put(id => old.get(id)); await route(); }];
  if (made) toast(T.madeFolder(to), [T.renameFolder, () => { const s = sheet(T.renameFolder, nameForm(to, T.save, d => { s.close(); renameFolder(to, d); })), i = s.el.querySelector('input')!; i.focus({ preventScroll: true }); i.select(); }], undo, UNDO);
  else toast(to ? T.movedTo(l.length, to) : T.movedOut(l.length), undo, undefined, UNDO);
}
function nameForm(value: string, label: string, ok: (name: string) => void) {
  const err = h('span', { class: 'err', id: 'fe', 'aria-live': 'polite' }), i = h('input', { value, maxLength: FOLDER_MAX, placeholder: T.folderEx, 'aria-describedby': 'fe', enterKeyHint: 'done', oninput: () => { err.textContent = ''; } }) as HTMLInputElement;
  return h('form', { class: 'nf', onsubmit: (e: Event) => { e.preventDefault(); const n = cleanName(i.value); if (!n) { err.textContent = T.folderNeed; i.focus(); return; } ok(n); } }, h('label', {}, T.folderName, i), err, h('button', { class: 'btn pri', type: 'submit' }, label));
}
function moveSheet(l: Book[], dirs: string[], dir: string) {
  const s = sheet(T.moveWhere(l.length), ...dirs.filter(d => d !== dir).map(d => h('button', { class: 'btn left', onclick: () => { s.close(); moveBooks(l, d); } }, icon('folder'), h('span', { class: 'clip' }, d))), l.some(b => b.folder) && h('button', { class: 'btn left', onclick: () => { s.close(); moveBooks(l, ''); } }, icon('x'), T.takeOut), h('h3', {}, T.newFolder), nameForm(l.length > 1 ? guess(l.map(b => b.title)) : '', T.makeMove, d => { s.close(); moveBooks(l, d); }));
}
async function renameFolder(from: string, to: string) {
  if (from === to) return; const all = await books(), l = all.filter(b => b.folder === from), merge = all.some(b => b.folder === to); if (dirOf(location.hash) === from) history.replaceState(null, '', dirHash(to));
  if (merge) return moveBooks(l, to); // 이미 있는 이름이면 합쳐지므로 되돌릴 수 있게 한다
  await patchBooks(l.map(b => b.id), b => { b.folder = to; }); await route();
}
function folderMenu(dir: string, l: Book[]) {
  const s = sheet(dir, nameForm(dir, T.renameFolder, d => { s.close(); renameFolder(dir, d); }), h('button', { class: 'btn', onclick: () => { s.close(); pick(); } }, icon('plus'), T.addHere), h('button', { class: 'btn', onclick: () => { s.close(); moveBooks(l, ''); } }, T.unfold));
}
function chooseFile(accept: string, multi: boolean, cb: (f: File[]) => void) { const i = h('input', { type: 'file', accept, multiple: multi, style: 'display:none' }) as HTMLInputElement; i.addEventListener('change', () => { const f = [...i.files || []]; i.remove(); if (f.length) cb(f); }); document.body.append(i); i.click(); }
const pick = () => chooseFile('.pdf,.epub,.docx,.txt,application/pdf,application/epub+zip', true, doImport);
let busy = false;
async function doImport(fs: File[]) {
  if (busy) return; busy = true; const msg = h('p', {}, T.preparing), bar = h('i', { style: 'width:0' }), w = h('div', { class: 'dim busy', role: 'status' }, h('div', { class: 'card' }, h('div', { class: 'sub clip nm' }), msg, h('div', { class: 'bar' }, bar))); document.body.append(w);
  let ok: Book | null = null, fresh = 0, dup = 0; const errs: string[] = [], dir = dirOf(location.hash);
  for (const [k, f] of fs.entries()) { w.querySelector('.nm')!.textContent = `${fs.length > 1 ? `${k + 1}/${fs.length} ` : ''}${f.name}`; bar.style.width = '0'; try { const r = await importFile(f, cfg.target, (s, p) => { msg.textContent = s; if (p !== undefined) bar.style.width = p * 100 + '%'; }, dir); ok = r.book; r.dup ? dup++ : fresh++; if (fs.length === 1) toast(r.redone ? T.redone : r.dup ? T.dup : T.splitDone(r.book.plan.episodes.length, used(r.book.plan.used))); } catch (e: any) { errs.push(`${f.name}: ${e.name === 'QuotaExceededError' ? T.noSpace : e.message}`); } }
  w.remove(); busy = false; navigator.storage?.persist?.().catch(() => {});
  if (fs.length === 1 && ok) go(`#/b/${ok.id}`); else await route();
  if (errs.length) sheet(T.addFailed, fs.length > 1 && h('p', {}, T.added(fresh, dup)), ...errs.map(e => h('p', { class: 'sub' }, e))); else if (fs.length > 1) toast(T.added(fresh, dup));
}

/* ---------- 다시 분석 ---------- */
async function redo(list: Book[]) {
  if (busy) return; const manual = list.filter(b => /manual|llm/.test(b.plan.used)), big = list.reduce((a, b) => a + b.pages, 0);
  const how = await new Promise<number>(r => { const b = (n: number, t: string, c = '') => h('button', { class: 'btn ' + c, onclick: () => { s.close(); r(n); } }, t), s = sheet(T.redo, h('p', { class: 'sub' }, T.redoBody(list.length, manual.length > 0, big > 600)), manual.length < list.length && b(2, T.redoSplit, 'pri'), b(1, T.redoKeep, manual.length < list.length ? '' : 'pri'), b(0, T.cancel)); }); if (!how) return;
  busy = true; await auto.run(true); const msg = h('p', {}, T.preparing), bar = h('i', { style: 'width:0' }), nm = h('div', { class: 'sub clip' }), w = h('div', { class: 'dim busy', role: 'status' }, h('div', { class: 'card' }, nm, msg, h('div', { class: 'bar' }, bar))); document.body.append(w);
  const lost: string[] = []; let ok = 0, wake: any = null; try { wake = await (navigator as any).wakeLock?.request('screen'); } catch { /* 없어도 진행 */ }
  for (const [k, b] of list.entries()) { nm.textContent = `${list.length > 1 ? `${k + 1}/${list.length} ` : ''}${b.title}`; try { await reanalyze(b, (s, p) => { msg.textContent = s; if (p !== undefined) bar.style.width = p * 100 + '%'; }, undefined, how === 2); ok++; } catch (e: any) { lost.push(e.message === 'NOFILE' ? `${b.title}: ${T.noOriginal}` : `${b.title}: ${e.message}`); } }
  wake?.release?.(); w.remove(); busy = false; await route(); if (lost.length) sheet(T.redoFailed, ...lost.map(e => h('p', { class: 'sub' }, e))); else toast(T.redoDone(ok));
}
function redoBar(all: Book[]) {
  const l = all.filter(b => outdated(b) && b.kind === 'pdf'); if (!l.length || flag('noredo' + ANALYZER)) return null;
  const el = h('div', { class: 'inst' }, h('span', { class: 'grow' }, h('strong', {}, T.redoTitle(l.length)), h('span', { class: 'sub' }, T.news)), h('button', { class: 'btn pri sm', onclick: () => redo(l) }, T.redoAll), ib('x', T.hideNotice, () => { flag('noredo' + ANALYZER, true); el.remove(); })); return el;
}

/* ---------- 작품 홈 ---------- */
function viewBook(b: Book) {
  const eps = b.plan.episodes, cur = b.pos ? epAt(b.plan, b.pos.b) : -1, list = h('ol', { class: 'eps' });
  const fill = () => list.replaceChildren(...(cfg.desc ? [...eps.keys()].reverse() : [...eps.keys()]).map(i => { const e = eps[i], rd = isRead(b, e); return h('li', {}, h('a', { href: `#/r/${b.id}/${i}`, class: (rd ? 'rd ' : '') + (i === cur ? 'cur' : ''), 'aria-current': i === cur ? 'true' : null }, h('span', { class: 'ep' }, `EP.${i + 1}`), h('span', { class: 'grow' }, h('strong', { class: 'clip2' }, e.title), h('span', { class: 'sub' }, `${fmt(e.chars)} · ${mins(e.chars, b)}`)), i === cur ? h('em', {}, T.reading) : rd ? h('em', { class: 'ok', 'aria-label': T.read }, icon('check')) : null)); }));
  fill(); const srt = h('button', { class: 'txt', onclick: () => { setCfg({ desc: !cfg.desc }); lab.textContent = cfg.desc ? T.latestFirst : T.oldestFirst; fill(); } }, icon('sort')), lab = h('span', {}, cfg.desc ? T.latestFirst : T.oldestFirst); srt.append(lab);
  const menu = () => { const ti = h('input', { value: b.title, 'aria-label': T.title }) as HTMLInputElement, au = h('input', { value: b.author, 'aria-label': T.author, placeholder: T.author }) as HTMLInputElement; const s = sheet(T.bookInfo, h('label', {}, T.title, ti), h('label', {}, T.author, au), h('button', { class: 'btn pri', onclick: async () => { b.title = ti.value.trim() || b.title; b.author = au.value.trim(); await putBook(b); s.close(); route(); } }, T.save), h('button', { class: 'btn', onclick: () => { s.close(); redo([b]); } }, T.redoText), h('button', { class: 'btn', onclick: async () => { s.close(); if (await ask(T.clearRead, T.clearReadBody, T.clear)) { b.read = []; b.pos = null; await putBook(b); route(); } } }, T.clearRead), h('button', { class: 'btn danger', onclick: async () => { s.close(); if (await ask(T.delBook, names([b]), T.del, true)) await remove([b], () => go(home)); } }, T.delBook)); };
  return h('main', { class: 'pg book' }, h('header', { class: 'top flo' }, ib('back', T.toLibrary, () => go(home)), h('span', { class: 'grow' }), ib('more', T.bookMenu, menu)),
    h('section', { class: 'bh' }, b.cover && h('div', { class: 'bg', style: `background-image:url("${b.cover}")` }), cover(b, 'lg'), h('div', { class: 'grow' }, h('h1', {}, b.title), b.author && h('p', {}, b.author), h('p', { class: 'sub' }, T.bookSum(eps.length, fmt(b.chars))), h('p', { class: 'sub' }, T.total(mins(b.chars, b))), h('p', { class: 'sub' }, [b.kind.toUpperCase(), b.pages && T.pages(b.pages), used(b.plan.used)].filter(Boolean).join(' · ')))),
    outdated(b) && h('div', { class: 'inst' }, h('span', { class: 'grow' }, h('strong', {}, T.newMethod), h('span', { class: 'sub' }, T.news)), h('button', { class: 'btn pri sm', onclick: () => redo([b]) }, T.redo)),
    !outdated(b) && b.plan.rev !== 2 && !/manual|llm/.test(b.plan.used) && !flag('nosplit' + b.id) && (() => { const el = h('div', { class: 'inst' }, h('span', { class: 'grow' }, h('strong', {}, T.newSplit), h('span', { class: 'sub' }, T.newSplitBody)), h('button', { class: 'btn pri sm', onclick: async () => { const blocks = await getText(b.id); if (!blocks) return; b.plan = makePlan({ blocks, outline: b.outline }, b.plan.method, retarget(b.plan.target, b.lang), b.plan.depth); await putBook(b); await route(); toast(T.splitDone(b.plan.episodes.length, used(b.plan.used))); } }, T.resplit), ib('x', T.hideNotice, () => { flag('nosplit' + b.id, true); el.remove(); })); return el; })(),
    b.warnings.map(w => h('p', { class: 'warn' }, warning(w))),
    h('div', { class: 'cta' }, h('a', { class: 'btn pri', href: `#/r/${b.id}/${Math.max(0, cur)}` }, cur < 0 ? T.firstEp : T.resumeEp(cur + 1)), h('a', { class: 'btn', href: `#/b/${b.id}/edit` }, icon('cut'), T.adjust)),
    h('div', { class: 'lh' }, h('h2', {}, T.eps + ' ', h('b', {}, eps.length)), srt), list);
}

/* ---------- 분편 조정 ---------- */
async function viewEdit(b: Book) {
  const blocks = await getText(b.id) || [], doc = { blocks, outline: b.outline }, hasO = new Set(b.outline.map(o => o.b)).size > 1, nh = headingMarks(blocks).length;
  const list = h('ol', { class: 'eps edit' }), sum = h('p', { class: 'sub' }), opts = h('div', { class: 'opts' });
  const set = async (p: Plan) => { b.plan = p; await putBook(b); draw(); };
  const re = async (m: Method, target = b.plan.target, depth = b.plan.depth) => { if (/manual|llm/.test(b.plan.used) && !await ask(T.resplit, T.resplitBody, T.resplit)) { draw(); return; } await set(makePlan(doc, m, target, depth)); };
  const M: [Method, string, boolean][] = [['auto', T.mAuto, true], ['outline', T.mOutline, hasO], ['headings', T.mHeadings, nh > 1], ['length', T.mLength, true]];
  let more = false;
  function draw() {
    const p = b.plan, marks = p.used === 'outline' ? b.outline : p.used === 'headings' ? headingMarks(blocks) : [], lvs = [...new Set(marks.map(m => m.lv))].sort(), k = unit(b.lang), about = (n: number) => `${T.about(n)} · ${mins(n, b)}`;
    const out = h('output', {}, about(p.target));
    opts.replaceChildren(h('label', { class: 'rng' }, h('span', {}, T.epLen + ' ', out), h('input', { type: 'range', min: 1500 * k, max: 15000 * k, step: 500 * k, value: p.target, oninput: (e: any) => { out.textContent = about(+e.target.value); }, onchange: (e: any) => { setCfg({ target: Math.round(+e.target.value / k) }); re(/manual|llm/.test(p.method) ? 'auto' : p.method, +e.target.value); } })),
      h('details', { open: more, ontoggle: (e: any) => { more = e.target.open; } }, h('summary', {}, T.basis(used(p.used)), icon('down')), h('div', { class: 'opts' }, h('div', { class: 'seg' }, M.map(([m, t, en]) => h('button', { disabled: !en, class: p.method === m ? 'on' : '', 'aria-pressed': String(p.method === m), onclick: () => re(m, p.target, 0) }, t))),
        lvs.length > 1 ? h('div', { class: 'seg' }, [0, ...lvs].map(d => h('button', { class: p.depth === d ? 'on' : '', 'aria-pressed': String(p.depth === d), onclick: () => re(p.method, p.target, d) }, d ? T.depth(d) : T.depthAuto))) : '' as any)),
      cfg.ai ? h('button', { class: 'btn', onclick: llm }, T.byAi) : '' as any);
    sum.textContent = T.editHelp(used(p.used), p.episodes.length);
    list.replaceChildren(...p.episodes.map((e, i) => h('li', {}, h('button', { onclick: () => one(i) }, h('span', { class: 'ep' }, `EP.${i + 1}`), h('span', { class: 'grow' }, h('strong', { class: 'clip2' }, e.title), h('span', { class: 'sub clip' }, `${fmt(e.chars)}${blocks[e.start]?.pg !== undefined ? T.fromPage(blocks[e.start].pg! + 1) : ''}`)), icon('more')))));
  }
  function one(i: number) {
    const e = b.plan.episodes[i], n = h('input', { value: e.title, 'aria-label': T.epTitle }) as HTMLInputElement;
    const s = sheet(`EP.${i + 1}`, h('label', {}, T.title, n), h('button', { class: 'btn pri', onclick: () => { s.close(); set(rename(b.plan, blocks, i, n.value.trim() || e.title)); } }, T.saveTitle), i > 0 && h('button', { class: 'btn', onclick: () => { s.close(); set(mergeUp(b.plan, blocks, i)); } }, T.mergeUp), h('button', { class: 'btn', onclick: () => { s.close(); cutAt(i); } }, T.splitIn));
  }
  function cutAt(i: number) {
    const e = b.plan.episodes[i], rows: HTMLElement[] = []; for (let k = e.start + 1; k < e.end; k++) { const x = blocks[k]; rows.push(h('button', { class: 'cutrow' + (x.t === 'h' ? ' hd' : ''), onclick: () => { s.close(); set(splitAt(b.plan, blocks, i, k, x.t === 'h' ? x.s.slice(0, 80) : T.cont(e.title.replace(/\s*\(\d+\/\d+\)$/, '')))); } }, x.t === 'img' ? (x.k === 'tbl' ? T.table : T.figure) : x.s.slice(0, 90))); }
    const s = sheet(T.whereSplit, ...rows);
  }
  function llm() {
    let big = false; const parts = h('div', { class: 'parts' }), ta = h('textarea', { rows: 5, placeholder: T.aiPh, 'aria-label': T.aiJson }) as HTMLTextAreaElement, er = h('p', { class: 'err', role: 'alert' });
    const fill = () => { const ps = prompts(b.title, blocks, big ? 30000 : 2000); parts.replaceChildren(h('div', { class: 'seg' }, [T.smallModel, T.bigModel].map((t, k) => h('button', { class: +big === k ? 'on' : '', onclick: () => { big = !!k; fill(); } }, t))), ...ps.map((p, k) => h('button', { class: 'btn', onclick: async (ev: any) => { try { await navigator.clipboard.writeText(p); ev.target.textContent = T.copiedN(k + 1, ps.length); } catch { sheet(T.prompt, h('textarea', { rows: 12, readOnly: true, value: p })); } } }, T.copyN(k + 1, ps.length)))); }; fill();
    const s = sheet(T.byAi, h('p', { class: 'sub' }, T.aiHelp), parts, h('label', {}, T.aiJsonLabel, ta), h('button', { class: 'btn', onclick: () => chooseFile('.json,.txt,application/json', true, async fs => { ta.value += (await Promise.all(fs.map(f => f.text()))).join('\n'); }) }, T.openJson), er, h('button', { class: 'btn pri', onclick: () => { try { const m = parseLlm(ta.value, blocks); s.close(); set(makePlan(doc, 'llm', b.plan.target, 0, m)); toast(T.aiDone(m.length)); } catch (e: any) { er.textContent = e.message; } } }, T.apply));
  }
  draw(); return h('main', { class: 'pg' }, h('header', { class: 'top' }, ib('back', T.toBook, () => go(`#/b/${b.id}`)), h('h1', { class: 'clip grow' }, T.adjust)), opts, sum, list);
}

/* ---------- 뷰어 ---------- */
let pdfCache: { id: string; pdf: any } | null = null, fileCache: { id: string; buf: ArrayBuffer } | null = null, queue: Promise<unknown> = Promise.resolve();
async function bookPdf(id: string) { if (pdfCache?.id !== id) { pdfCache?.pdf.loadingTask.destroy(); pdfCache = null; const f = await getFile(id); if (!f) throw new Error('NOFILE'); pdfCache = { id, pdf: await openPdf(f) }; } return pdfCache.pdf; }
/** 그림 블록 하나를 원본에서 그려 온다 */
async function picture(b: Book, x: Block, width: number): Promise<HTMLElement> {
  if (x.box) return renderPart(await bookPdf(b.id), x.pg! + 1, x.box, width);
  if (fileCache?.id !== b.id) { const buf = await getFile(b.id); if (!buf) throw new Error('NOFILE'); fileCache = { id: b.id, buf }; }
  const { readPicture } = await import('./core/others.ts'), blob = readPicture(fileCache.buf, x.src!); if (!blob) throw new Error('NOFILE');
  const url = URL.createObjectURL(blob), im = h('img', { alt: '' }) as HTMLImageElement; im.src = url; try { await im.decode(); } finally { URL.revokeObjectURL(url); } return im;
}
let autoListen = '', sleepAt = 0, sleepEp = false; // 다음 회차로 넘어가도 이어서 읽는다
function viewReader(b: Book, blocks: Block[], i: number) {
  const eps = b.plan.episodes; let e = eps[i], art!: HTMLElement; document.body.className = 'reading';
  const nodes: [number, HTMLElement][] = [], linked = hiddenNotes(blocks); let dead = false;
  const note = (r: Ref) => { const list = blocks.slice(r.n!, r.m ?? r.n! + 1); sheet(T.note(r.l.replace(/[()[\]]/g, '')), h('div', { class: 'fnb' }, list.map((x, k) => h('p', {}, noteBody(x.s, k === 0))))); };
  // 그림은 화면 가까이 왔을 때 하나씩 그린다. 비율로 자리를 먼저 잡아 본문이 밀리지 않는다
  const look = new IntersectionObserver(es => { for (const en of es) if (en.isIntersecting) { look.unobserve(en.target); (en.target as any).draw(); } }, { rootMargin: '1200px 0px' });
  const pic = (x: Block) => {
    const name = x.k === 'tbl' ? T.table : T.figure, wide = x.box ? Math.min(100, Math.max(38, (x.box[2] - x.box[0]) / 0.74 * 100)) : Math.min(100, (x.ar || 1) * 95), el = h('button', { class: `img ${x.k}`, 'aria-label': T.figZoom(name), style: `width:${wide}%;aspect-ratio:${x.ar || 1.4}`, onclick: (ev: Event) => { ev.stopPropagation(); enlarge(x, name); } });
    (el as any).draw = () => { queue = queue.then(async () => { if (dead) return; try { const w = el.getBoundingClientRect().width || innerWidth, c = await picture(b, x, Math.min(2200, w * Math.min(devicePixelRatio, 3))); el.replaceChildren(c); el.classList.add('ok'); } catch { el.replaceWith(Object.assign(h('p', { class: 'lostimg' }, T.figLost))); } }); };
    look.observe(el); return el;
  };
  const enlarge = (x: Block, name: string) => {
    let z = 1; const box = h('div', { class: 'ob mid' }), w = h('div', { class: 'orig', role: 'dialog', 'aria-label': name }, h('header', {}, ib('x', T.close, () => w.remove()), h('span', { class: 'grow' }), h('button', { class: 'btn sm', onclick: () => { z = z === 1 ? 2.5 : 1; size(); } }, T.zoom)), box); document.body.append(w);
    const size = () => { const c = box.firstElementChild as HTMLElement | null; if (c) { c.style.width = z * 100 + '%'; box.classList.toggle('mid', z === 1); } };
    picture(b, x, Math.min(3200, innerWidth * Math.min(devicePixelRatio, 3) * 2)).then(c => { box.replaceChildren(c); size(); }).catch(() => { box.textContent = T.figLost; });
  };
  // 문장 속 코드 구간을 나눠서 표시한다
  const plain = (x: Block, a: number, z: number): Kid[] => { const o: Kid[] = []; let q = a; for (const [s, t] of x.c || []) { const f = Math.max(s, q), g = Math.min(t, z); if (f >= g) continue; if (f > q) o.push(x.s.slice(q, f)); o.push(h('code', {}, x.s.slice(f, g))); q = g; } if (q < z) o.push(x.s.slice(q, z)); return o; };
  const codeBox = (x: Block) => { const b = ib('copy', T.copyCode, async ev => { ev.stopPropagation(); try { await navigator.clipboard.writeText(x.s); b.replaceChildren(icon('check')); setTimeout(() => b.replaceChildren(icon('copy')), 1400); toast(T.codeCopied); } catch { sheet(T.code, h('textarea', { rows: 12, readOnly: true, value: x.s })); } }); return h('div', { class: 'code' }, h('pre', { tabIndex: 0, 'aria-label': T.code }, h('code', {}, x.s)), b); };
  const text = (x: Block): Kids => { if (!x.r?.length) return plain(x, 0, x.s.length); const o: Kid[] = []; let q = 0; for (const r of x.r) { o.push(...plain(x, q, r.a)); q = r.a; o.push(r.n === undefined ? h('sup', { class: 'fn' }, r.l) : h('button', { class: 'fn', 'aria-label': T.noteOpen(r.l), onclick: (ev: Event) => { ev.stopPropagation(); note(r); } }, r.l)); } o.push(...plain(x, q, x.s.length)); return o; };
  // 화면에 이어 붙인 회차들. 끝에 가까워지면 다음 회차를 아래에 붙여 끊김 없이 읽는다
  const secs: { i: number; e: Episode; art: HTMLElement; el: HTMLElement }[] = [], FLOW = 8;
  const mount = (j: number): HTMLElement => {
    const x0 = eps[j], a = h('article', { class: 'txtb' }), first = blocks[x0.start], skip = first?.t === 'h' && x0.title.startsWith(first.s.slice(0, 20)) ? x0.start + 1 : x0.start;
    const only = blocks.slice(skip, x0.end).every((x, k) => linked.has(skip + k) || x.t === 'h'), hideNotes = !cfg.notes && !only; // 주석만 모인 회차는 그대로 보여준다
    for (let k = skip; k < x0.end; k++) { const x = blocks[k]; if (hideNotes && linked.has(k) || x.t === 'break' && (k === skip || k === x0.end - 1)) continue; const n = x.t === 'img' ? pic(x) : x.t === 'code' ? codeBox(x) : h(x.t === 'h' ? 'h3' : 'p', { class: x.t === 'quote' ? 'note' : x.t }, text(x)); nodes.push([k, n]); a.append(n); }
    a.addEventListener('click', tap); const el = h('section', {}, secs.length > 0 && h('p', { class: 'sub ends' }, T.epEnd(j)), h('div', { class: 'rh' }, h('span', {}, `EP.${j + 1}`), h('h1', {}, x0.title)), a); secs.push({ i: j, e: x0, art: a, el }); return el;
  };
  const tap = (ev: Event) => { if (String(getSelection())) return; if (ear) { const m = ev as MouseEvent, q = nodes.findIndex(x => x[1].contains(m.target as Node)); if (q >= 0 && part(q)) { touched = 0; ear.from(q, ear.index(q, offsetIn(nodes[q][1], m.clientX, m.clientY)), true); } return; } clearTimeout(hide); ui(!document.body.classList.contains('ui')); };
  const nav = (d: number) => { const j = i + d; if (j < 0) return toast(T.isFirst); if (j >= eps.length) return toast(T.isLast); if (d > 0) done(); target = j; location.replace(`#/r/${b.id}/${j}`); };
  let target = -1;
  const bar = h('i', {}), pctEl = h('b', { class: 'pct' }, '0%');
  const tt = h('strong', { class: 'clip2' }), ts = h('span', { class: 'sub clip' }), pv = h('button', { onclick: () => nav(-1) }, icon('back'), T.prev) as HTMLButtonElement, nx = h('button', { onclick: () => nav(1) }, T.next, icon('next')) as HTMLButtonElement;
  const top = h('header', { class: 'rt' }, ib('back', T.toEpisodes, () => { flush(); location.replace(`#/b/${b.id}`); }), h('div', { class: 'grow' }, tt, ts), canListen && ib('phones', T.listen, () => listen()), b.file && ib('page', T.original, () => original()));
  const deck = h('div', { class: 'deck', role: 'group', 'aria-label': T.listen }), bot = h('footer', { class: 'rb' }, h('div', { class: 'bar' }, bar), deck, h('div', { class: 'rbn' }, pv, h('button', { onclick: toc }, icon('list'), T.list), h('button', { onclick: opts }, icon('gear'), T.settings), nx));
  const end = h('section', { class: 'fin' }), tail = () => { const l = secs.at(-1)!.i; end.replaceChildren(h('p', { class: 'sub' }, T.epEnd(l + 1)), l < eps.length - 1 ? h('button', { class: 'btn pri nx', onclick: () => jump(l + 1) }, h('span', { class: 'grow' }, h('small', {}, T.nextEp(l + 2)), h('strong', { class: 'clip2' }, eps[l + 1].title)), icon('next')) : h('p', {}, T.isLast), h('button', { class: 'btn', onclick: () => { flush(); location.replace(`#/b/${b.id}`); } }, T.episodes)); };
  /* ---------- 듣기 ---------- */
  let ear: ReturnType<typeof listener> | null = null, touched = 0; const lang = b.lang || 'ko', HL = 'say', css = (globalThis as any).CSS, Hi = (globalThis as any).Highlight;
  const part = (k: number) => { const n = nodes[k]; if (!n) return undefined; const x = blocks[n[0]]; return x.t === 'img' || x.t === 'code' || x.t === 'break' || !x.s.trim() ? null : { el: n[1], s: x.s, head: x.t === 'h' }; };
  const secOf = (k: number) => secs.find(x => nodes[k][0] >= x.e.start && nodes[k][0] < x.e.end), unmark = () => { css?.highlights?.delete(HL); root.querySelector('.saying')?.classList.remove('saying'); };
  const show = (el: HTMLElement, r: Range | null) => {
    unmark(); if (r && Hi && css?.highlights) css.highlights.set(HL, new Hi(r)); else el.classList.add('saying');
    if (Date.now() - touched < 4000) return; const q = (r || el).getBoundingClientRect(); if (q.top < 90 || q.bottom > innerHeight - 130) scrollTo({ top: scrollY + q.top - innerHeight * 0.28, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); // 손으로 넘기는 동안에는 따라가지 않는다
  };
  const paintDeck = () => { if (!ear) return; const on = ear.on; deck.replaceChildren(ib('x', T.listenEnd, unlisten), ib('prevS', T.sayPrev, () => ear?.step(-1)), ib(on ? 'pause' : 'play', on ? T.sayPause : T.sayPlay, () => { if (ear?.on) ear.pause(); else { touched = 0; ear?.play(); } }), h('span', {}), ib('nextS', T.sayNext, () => ear?.step(1)), h('button', { class: 'spd', 'aria-label': T.saySet, onclick: earOpts }, `${cfg.rate.toFixed(1)}×`, icon('gear'))); };
  function listen() {
    if (ear) return; const y = 60; let k = nodes.findIndex(x => x[1].getBoundingClientRect().bottom > y), j = 0; if (k < 0) k = 0;
    let was = ''; ear = listener({ lang, part, show, tone: () => ({ rate: cfg.rate, pitch: cfg.pitch, rest: cfg.calm ? 450 : 100, voice: cfg.voice?.[lang] || '' }),
      next: q => { const a = secOf(q), z = secOf(q - 1); if (sleepAt && Date.now() > sleepAt) { sleepAt = 0; toast(T.slept); return false; } if (a !== z && sleepEp) { sleepEp = false; toast(T.slept); return false; } return true; },
      change: () => { const now = `${ear?.on} ${cfg.rate}`; if (now !== was) { was = now; paintDeck(); } }, fail: w => sheet(T.listen, h('p', {}, w === 'voice' ? T.noVoice : T.noStart)),
      finish: () => { const l = secs.at(-1)!.i; if (sleepEp || sleepAt && Date.now() > sleepAt || l >= eps.length - 1) { sleepEp = false; sleepAt = 0; toast(l >= eps.length - 1 ? T.isLast : T.slept); paintDeck(); return; } autoListen = b.id; jump(l + 1); } });
    if (part(k)) { const l = ear.spans(k), n = l.findIndex(x => { const r = rangeIn(nodes[k][1], x); return !!r && r.getBoundingClientRect().bottom > y; }); j = Math.max(0, n); }
    document.body.classList.add('say'); clearTimeout(hide); ear.from(k, j, true); paintDeck();
  }
  function unlisten() { ear?.end(); ear = null; unmark(); sleepAt = 0; sleepEp = false; document.body.classList.remove('say'); ui(true); }
  function earOpts() {
    const body = h('div', { class: 'ro' }), set = (p: Partial<Cfg>) => { setCfg(p); draw(); paintDeck(); ear?.again(); }, near = (v: number, a: number, z: number) => Math.min(z, Math.max(a, +v.toFixed(1)));
    const row = (lab: string, val: string, dn: () => void, up: () => void) => h('div', { class: 'stp' }, h('span', { class: 'grow' }, lab), h('div', { class: 'num' }, h('button', { 'aria-label': T.less(lab), onclick: dn }, icon('minus')), h('b', {}, val), h('button', { 'aria-label': T.more(lab), onclick: up }, icon('plus'))));
    const draw = () => { const l = voices(lang), v = l.find(x => x.voiceURI === cfg.voice?.[lang]) || l[0], left = sleepAt ? Math.max(1, Math.ceil((sleepAt - Date.now()) / 6e4)) : 0;
      body.replaceChildren(h('div', { class: 'seg', role: 'group', 'aria-label': T.saySet }, ([[T.sayPlain, false, 1], [T.sayCalm, true, .9]] as const).map(([n, c, r]) => h('button', { class: cfg.calm === c ? 'on' : '', 'aria-pressed': String(cfg.calm === c), onclick: () => set({ calm: c, rate: r, pitch: 3 }) }, n))), h('p', { class: 'sub' }, T.sayCalmBody), row(T.sayRate, cfg.rate.toFixed(1), () => set({ rate: near(cfg.rate - .1, .5, 2) }), () => set({ rate: near(cfg.rate + .1, .5, 2) })), row(T.sayPitch, String(cfg.pitch), () => set({ pitch: near(cfg.pitch - 1, 1, 5) }), () => set({ pitch: near(cfg.pitch + 1, 1, 5) })),
        h('h3', {}, T.sayVoice), l.length ? h('div', { class: 'fts vcs' }, l.map(x => h('button', { class: x === v ? 'on' : '', 'aria-pressed': String(x === v), onclick: () => set({ voice: { ...cfg.voice, [lang]: x.voiceURI } }) }, h('span', { class: 'clip' }, x.name.replace(/\s*\(.*\)$/, ''))))) : h('p', { class: 'sub' }, T.voiceNone),
        h('h3', {}, left ? T.sleepLeft(left) : T.sleep), h('div', { class: 'seg' }, ([[T.sleepOff, !sleepAt && !sleepEp, () => { sleepAt = 0; sleepEp = false; }], [T.minN(15), false, () => { sleepAt = Date.now() + 9e5; sleepEp = false; }], [T.minN(30), false, () => { sleepAt = Date.now() + 18e5; sleepEp = false; }], [T.sleepEp, sleepEp, () => { sleepAt = 0; sleepEp = true; }]] as [string, boolean, () => void][]).map(([n, on, f]) => h('button', { class: on ? 'on' : '', 'aria-pressed': String(on), onclick: () => { f(); draw(); } }, n))),
        h('p', { class: 'sub' }, T.sayNote)); };
    draw(); sheet(T.saySet, body).el.parentElement!.classList.add('see');
  }
  const onTouch = () => { touched = Date.now(); }; addEventListener('touchmove', onTouch, { passive: true }); addEventListener('wheel', onTouch, { passive: true });
  const jump = (j: number) => { done(); target = j; location.replace(`#/r/${b.id}/${j}`); };
  const face = () => { tt.textContent = e.title; ts.replaceChildren(`EP.${i + 1} · `, pctEl, ` · ${b.title}`); pv.disabled = i === 0; nx.disabled = i === eps.length - 1; };
  const body = h('div', {}, mount(i)); art = secs[0].art; const root = h('main', { class: 'rd-pg' }, top, body, end, bot); face(); tail();
  app.replaceChildren(root);
  const grow = () => { while (cfg.flow && ready && !dead && secs.length < FLOW && secs.at(-1)!.i < eps.length - 1 && end.getBoundingClientRect().top < innerHeight * 2.5) { body.append(mount(secs.at(-1)!.i + 1)); tail(); } };
  const ui = (on: boolean) => document.body.classList.toggle('ui', on); ui(true); let hide = window.setTimeout(() => ui(false), 2200);
  const here = () => { const y = 80; let lo = 0, hi = nodes.length - 1; while (lo < hi) { const m = (lo + hi) >> 1; nodes[m][1].getBoundingClientRect().bottom > y ? hi = m : lo = m + 1; } const n = nodes[lo]; if (!n) return { b: e.start, f: 0 }; const r = n[1].getBoundingClientRect(); return { b: n[0], f: Math.min(1, Math.max(0, (y - r.top) / (r.height || 1))) }; };
  let t = 0, ready = false, ly = 0, quiet = 0;
  const done = () => { b.read = addRead(b.read, e.start, e.end); };
  const flush = () => { if (dead || !ready) return; b.pos = here(); b.opened = Date.now(); putBook(b); };
  const prog = () => {
    grow(); const now = secs.findLast(x => x.el.getBoundingClientRect().top < innerHeight * 0.4) || secs[0];
    if (ready) for (const x of secs) if (!isRead(b, x.e) && x.art.getBoundingClientRect().bottom <= innerHeight * 1.005) b.read = addRead(b.read, x.e.start, x.e.end);
    if (now.i !== i) { i = now.i; e = now.e; art = now.art; face(); history.replaceState(history.state, '', `#/r/${b.id}/${i}`); }
    const a = art.getBoundingClientRect(), p = Math.min(1, Math.max(0, (innerHeight - a.top) / a.height)); bar.style.width = p * 100 + '%'; pctEl.textContent = Math.round(p * 100) + '%';
  };
  const onS = () => { prog(); if (performance.now() < quiet) ly = scrollY; else if (ready && Math.abs(scrollY - ly) > 40) { if (scrollY > ly) { clearTimeout(hide); ui(false); } else if (ear && Date.now() - touched < 1000) ui(true); ly = scrollY; } clearTimeout(t); t = window.setTimeout(flush, 400); };
  const onV = () => { if (document.visibilityState === 'hidden') { flush(); ear?.pause(); } }, onK = (k: KeyboardEvent) => { if (document.querySelector('.dim,.orig')) { if (k.key === 'Escape') document.querySelector('.orig')?.remove(); return; } if (k.key === 'ArrowLeft') nav(-1); if (k.key === 'ArrowRight') nav(1); };
  addEventListener('scroll', onS, { passive: true }); document.addEventListener('visibilitychange', onV); addEventListener('pagehide', flush); addEventListener('keydown', onK);
  leave = () => { ear?.end(); ear = null; css?.highlights?.delete(HL); removeEventListener('touchmove', onTouch); removeEventListener('wheel', onTouch); look.disconnect(); clearTimeout(t); clearTimeout(hide); if (target >= 0) { b.pos = { b: eps[target].start, f: 0 }; b.opened = Date.now(); putBook(b); } else flush(); dead = true; removeEventListener('scroll', onS); document.removeEventListener('visibilitychange', onV); removeEventListener('pagehide', flush); removeEventListener('keydown', onK); document.body.className = ''; };
  const restore = (p: { b: number; f: number }) => { const n = nodes.find(x => x[0] >= p.b)?.[1]; if (n && n !== nodes[0]?.[1]) { const r = n.getBoundingClientRect(); scrollTo(0, scrollY + r.top + r.height * p.f - 80); } else scrollTo(0, 0); ly = scrollY; };
  const at = b.pos && b.pos.b >= e.start && b.pos.b < e.end ? { ...b.pos } : null;
  scrollTo(0, 0); const begin = () => { if (dead) return; if (at) restore(at); ly = scrollY; ready = true; prog(); flush(); if (autoListen === b.id) listen(); autoListen = ''; };
  (document.fonts?.ready ?? Promise.resolve()).then(() => requestAnimationFrame(begin));
  const keep = (f: () => void) => { quiet = performance.now() + 500; const p = here(); f(); requestAnimationFrame(() => restore(p)); };
  function toc() { const s = sheet(`${T.eps} ${eps.length}`, h('ol', { class: 'eps' }, eps.map((x, k) => h('li', {}, h('button', { class: (isRead(b, x) ? 'rd ' : '') + (k === i ? 'cur' : ''), onclick: () => { s.close(); if (k !== i) { target = k; location.replace(`#/r/${b.id}/${k}`); } } }, h('span', { class: 'ep' }, `EP.${k + 1}`), h('strong', { class: 'grow' }, h('span', { class: 'clip2' }, x.title))))))); s.el.querySelector('.cur')?.scrollIntoView({ block: 'center' }); }
  function opts() {
    const body = h('div', { class: 'ro' }), step = (lab: string, val: string, dn: () => void, up: () => void, run: (f: () => void) => void = f => { keep(f); draw(); }) => h('div', { class: 'stp' }, h('span', { class: 'grow' }, lab), h('div', { class: 'num' }, h('button', { 'aria-label': T.less(lab), onclick: () => run(dn) }, icon('minus')), h('b', {}, val), h('button', { 'aria-label': T.more(lab), onclick: () => run(up) }, icon('plus')))), cl = (v: number, a: number, z: number) => Math.min(z, Math.max(a, +v.toFixed(2)));
    const tone = (k: number, l: number) => { setCfg({ ink: { ...cfg.ink, [cfg.theme]: [k, l] } }); draw(); };
    const draw = () => body.replaceChildren(h('div', { class: 'ths' }, THEMES().map(([k, n, bg, fg]) => h('button', { style: `background:${bg};color:${fg}`, class: cfg.theme === k ? 'on' : '', 'aria-pressed': String(cfg.theme === k), onclick: () => { setCfg({ theme: k }); draw(); } }, n))),
      h('div', { class: 'inks', role: 'group', 'aria-label': T.inkColor }, [T.inkBase, T.inkCream, T.inkBlue, T.inkSage].map((n, k) => h('button', { class: inkIn(cfg.theme)[0] === k ? 'on' : '', 'aria-pressed': String(inkIn(cfg.theme)[0] === k), onclick: () => tone(k, inkIn(cfg.theme)[1]) }, h('i', { style: `background:${ink(cfg.theme, k, inkIn(cfg.theme)[1])}` }), n))),
      step(T.inkLevel, String(inkIn(cfg.theme)[1]), () => tone(inkIn(cfg.theme)[0], Math.max(1, inkIn(cfg.theme)[1] - 1)), () => tone(inkIn(cfg.theme)[0], Math.min(LEVELS, inkIn(cfg.theme)[1] + 1)), f => f()), // 색은 줄 위치를 바꾸지 않으므로 스크롤을 건드리지 않는다
      h('div', { class: 'fts' }, FONTS().map(([k, n, f]) => h('button', { style: `font-family:${f}`, class: cfg.font === k ? 'on' : '', 'aria-pressed': String(cfg.font === k), onclick: () => { keep(() => setCfg({ font: k })); draw(); } }, n))),
      step(T.fontSize, String(cfg.size), () => setCfg({ size: cl(cfg.size - 1, 12, 34) }), () => setCfg({ size: cl(cfg.size + 1, 12, 34) })), step(T.lineH, cfg.lh.toFixed(2), () => setCfg({ lh: cl(cfg.lh - .1, 1.3, 2.8) }), () => setCfg({ lh: cl(cfg.lh + .1, 1.3, 2.8) })), step(T.paraGap, cfg.gap.toFixed(1), () => setCfg({ gap: cl(cfg.gap - .3, 0, 3) }), () => setCfg({ gap: cl(cfg.gap + .3, 0, 3) })), step(T.margin, String(cfg.pad), () => setCfg({ pad: cl(cfg.pad - 4, 6, 60) }), () => setCfg({ pad: cl(cfg.pad + 4, 6, 60) })),
      ...([['indent', T.indent], ['just', T.justify]] as const).map(([k, n]) => h('label', { class: 'stp' }, h('span', { class: 'grow' }, n), h('input', { type: 'checkbox', role: 'switch', checked: cfg[k], onchange: () => keep(() => setCfg({ [k]: !cfg[k] })) }))));
    draw(); const s = sheet(T.view, body, h('label', { class: 'stp' }, h('span', { class: 'grow' }, T.flow), h('input', { type: 'checkbox', role: 'switch', checked: cfg.flow, onchange: () => { flush(); setCfg({ flow: !cfg.flow }); route(); } })), linked.size > 0 && h('label', { class: 'stp' }, h('span', { class: 'grow' }, T.notesInline), h('input', { type: 'checkbox', role: 'switch', checked: cfg.notes, onchange: () => { flush(); setCfg({ notes: !cfg.notes }); route(); } })));
    s.el.parentElement!.classList.add('see'); // 바꾸는 색과 크기가 본문에서 바로 보이게 한다
  }
  async function original() {
    let n = (blocks[here().b]?.pg ?? 0) + 1, z = 1, my = 0; const box = h('div', { class: 'ob' }, T.opening), lab = h('span', {}, '');
    const w = h('div', { class: 'orig', role: 'dialog', 'aria-label': T.origPage }, h('header', {}, ib('x', T.close, () => w.remove()), h('span', { class: 'grow' }), ib('back', T.pgPrev, () => { if (n > 1) { n--; show(); } }), lab, ib('next', T.pgNext, () => { if (n < b.pages) { n++; show(); } }), h('span', { class: 'grow' }), h('button', { class: 'btn sm', onclick: () => { z = z === 1 ? 2 : 1; show(); } }, T.zoom)), box); document.body.append(w);
    const show = async () => { const k = ++my; lab.textContent = `${n} / ${b.pages}`; try { const c = await renderPage(await bookPdf(b.id), n, Math.min(2400, innerWidth * z * Math.min(devicePixelRatio, z === 1 ? 3 : 2))); if (k !== my) return; c.style.width = z * 100 + '%'; box.replaceChildren(c); } catch { box.textContent = T.origFail; } }; show();
  }
}

/* ---------- 설정 ---------- */
function langPicker(after: () => void) { return h('div', { class: 'seg', role: 'group', 'aria-label': 'Language / 언어' }, ([['', T.langAuto], ['ko', '한국어'], ['en', 'English']] as const).map(([k, n]) => h('button', { class: langChoice() === k ? 'on' : '', 'aria-pressed': String(langChoice() === k), onclick: () => { setLang(k); paint(); after(); } }, n))); }
function sizePicker(): HTMLElement { const w = h('div', { class: 'seg', role: 'group', 'aria-label': T.uiSize }), draw = () => w.replaceChildren(...[T.uiS, T.uiM, T.uiL, T.uiXL].map((n, k) => h('button', { class: cfg.ui === SIZES[k] ? 'on' : '', 'aria-pressed': String(cfg.ui === SIZES[k]), onclick: () => { setCfg({ ui: SIZES[k] }); draw(); } }, n))); draw(); return w; }
async function viewSettings() {
  const est = await navigator.storage?.estimate?.().catch(() => null), per = await navigator.storage?.persisted?.().catch(() => false), inc = h('input', { type: 'checkbox', role: 'switch' }) as HTMLInputElement;
  const mb = (n = 0) => n > 1e9 ? (n / 1e9).toFixed(1) + 'GB' : Math.round(n / 1e6) + 'MB';
  return h('main', { class: 'pg set' }, h('header', { class: 'top' }, ib('back', T.toLibrary, () => go(home)), h('h1', {}, T.settings)),
    h('section', { class: 'card' }, h('h2', {}, T.lang), langPicker(route)),
    h('section', { class: 'card' }, h('h2', {}, T.uiSize), sizePicker(), h('p', { class: 'sub' }, T.uiSizeBody)),
    h('section', { class: 'card' }, h('h2', {}, T.howTo), !installed() && h('button', { class: 'btn', onclick: install }, T.installApp), h('button', { class: 'btn', onclick: () => tour() }, T.showHowTo)),
    h('section', { class: 'card' }, h('h2', {}, T.reader), h('label', { class: 'stp' }, h('span', { class: 'grow' }, T.flow), h('input', { type: 'checkbox', role: 'switch', checked: cfg.flow, onchange: () => setCfg({ flow: !cfg.flow }) }))),
    await autoCard(),
    h('section', { class: 'card' }, h('h2', {}, T.manualBackup), h('p', { class: 'sub' }, T.manualBackupBody), h('label', { class: 'stp' }, h('span', { class: 'grow' }, T.withPdf), inc),
      h('div', { class: 'row2' }, h('button', { class: 'btn', onclick: async (e: any) => { const t = e.currentTarget; t.disabled = true; try { const bl = await exportAll(inc.checked); const nm = `hanpyeon-${new Date().toISOString().slice(0, 10)}.zip`; const s = sheet(T.backupReady, h('p', { class: 'sub' }, `${nm} · ${mb(bl.size) === '0MB' ? T.under1 : mb(bl.size)}`), h('button', { class: 'btn pri', onclick: async () => { s.close(); if (await save(bl, nm)) await auto.markOut(); } }, T.saveFile)); } catch (x: any) { toast(`${T.backupFail} ${x.message}`); } t.disabled = false; } }, T.makeBackup), h('button', { class: 'btn', onclick: () => chooseFile('.zip,application/zip', false, async ([f]) => { if (!await ask(T.loadBackup, T.loadBackupBody, T.load)) return; try { toast(T.loaded(await importAll(f))); } catch (x: any) { toast(x.message); } }) }, T.load))),
    h('section', { class: 'card' }, h('h2', {}, T.storage), h('p', { class: 'sub' }, `${T.usage(mb(est?.usage))} ${per ? T.kept : T.notKept}`), h('p', { class: 'sub' }, T.localOnly)),
    h('section', { class: 'card' }, h('h2', {}, T.advanced), h('label', { class: 'stp' }, h('span', { class: 'grow' }, T.aiOn), h('input', { type: 'checkbox', role: 'switch', checked: cfg.ai, onchange: () => setCfg({ ai: !cfg.ai }) })), h('p', { class: 'sub' }, T.aiOnBody)),
    h('section', { class: 'card' }, h('h2', {}, T.license), h('p', { class: 'sub' }, `${T.app} ${__VERSION__}`), h('p', { class: 'sub' }, '© 2026 William Dongyeon Kim · Apache License 2.0'), h('p', { class: 'sub' }, T.fontLic), h('button', { class: 'btn', onclick: async () => { const t = await fetch('./notices.txt').then(r => r.text()).catch(() => T.noticeFail); sheet(T.oss, h('pre', { class: 'lic' }, t)); } }, T.ossShow)));
}

/* ---------- 설치와 사용법 ---------- */
const flag = (k: string, v?: boolean): boolean => { try { if (v === undefined) return localStorage.getItem(k) === '1'; v ? localStorage.setItem(k, '1') : localStorage.removeItem(k); } catch { /* 저장 불가 */ } return !!v; };
const rich = (s: string) => s.split(/(\{\w+\})/).map(x => { const m = x.match(/^\{(\w+)\}$/); return m ? h('span', { class: 'ii' }, icon(m[1] === 'more' ? 'dots' : m[1])) : x; });
function guide(): Kid[] {
  const w = way(); if (w === 'prompt') return [];
  return [h('ol', { class: 'steps' }, T.steps[w].map(s => h('li', {}, h('span', {}, rich(s))))), w === 'inapp' && h('button', { class: 'btn', onclick: async (e: any) => { try { await navigator.clipboard.writeText(location.origin + location.pathname); e.target.textContent = T.copied; } catch { e.target.textContent = location.host; } } }, T.copyUrl), splitStorage() && h('p', { class: 'warn' }, T.splitWarn)].filter(Boolean) as Kid[];
}
/** 지원하는 브라우저에서는 바로 설치 창을, 아니면 순서를 보여준다 */
async function install() { if (way() === 'prompt') { if (await promptInstall()) toast(T.installed); return; } sheet(T.installApp, ...guide()); }
function installBar() {
  if (installed() || flag('noinstall')) return null;
  const el = h('div', { class: 'inst' }, h('span', { class: 'grow' }, h('strong', {}, T.installTitle), h('span', { class: 'sub' }, T.installSub)), h('button', { class: 'btn sm', onclick: install }, T.install), ib('x', T.installHide, () => { flag('noinstall', true); el.remove(); })); return el;
}
onInstallChange(() => { if (installed() || /^#?\/?$/.test(location.hash)) { if (!document.querySelector('.dim') && !document.body.className) route(); } });
let toured = false;
async function firstTour() { if (toured || flag('notour') || document.querySelector('.dim') || (await books()).length) return; toured = true; flag('notour', true); tour(true); }
function tour(first = false) {
  const rows = (...r: [string, string][]) => h('div', { class: 'demo', 'aria-hidden': 'true' }, r.map(([a, b]) => h('div', {}, h('span', { class: 'ep' }, a), h('span', {}, b))));
  type Step = { t: string; b: () => Kid[] };
  const steps = (): Step[] => [
    { t: T.t1, b: () => [first && langPicker(() => { s.close(); route().then(() => tour(true)); }), rows(['EP.1', `${T.demo} (1/3)`], ['EP.2', `${T.demo} (2/3)`], ['EP.3', `${T.demo} (3/3)`]), h('p', {}, T.t1b), h('p', { class: 'sub' }, T.t1c)] },
    ...(installed() ? [] : [{ t: T.t2, b: () => way() === 'prompt' ? [h('p', {}, T.t2b), h('button', { class: 'btn pri', onclick: async () => { const ok = await promptInstall(); draw(); if (ok) toast(T.installed); } }, T.t2c)] : installed() ? [h('p', {}, T.t2d)] : guide() } as Step]),
    { t: T.t3, b: () => [h('ol', { class: 'steps' }, [T.t3a, T.t3b, T.t3c, T.holdTip].map(s => h('li', {}, h('span', {}, s)))), h('p', { class: 'sub' }, T.t3d)] },
    { t: T.t4, b: () => [h('ol', { class: 'steps' }, [T.t4a, T.t4b, T.t4c].map(s => h('li', {}, h('span', {}, rich(s))))), h('p', { class: 'sub' }, T.t4d)] },
    { t: T.t5, b: () => [h('p', {}, T.t5a), h('p', { class: 'sub' }, auto.canFolder() ? T.t5b : T.t5c)] },
  ];
  let i = 0; const all = steps(), box = h('div', { class: 'tour' }), chk = h('input', { type: 'checkbox', role: 'switch', checked: flag('notour'), onchange: (e: any) => flag('notour', e.target.checked) });
  const draw = () => { const last = i === all.length - 1; box.replaceChildren(h('div', { class: 'tour-b', 'aria-live': 'polite' }, h('p', { class: 'ep' }, `${i + 1} / ${all.length}`), h('h3', {}, all[i].t), ...all[i].b().filter(Boolean) as Node[]),
    h('div', { class: 'row2' }, i > 0 && h('button', { class: 'btn', onclick: () => { i--; draw(); } }, T.back), h('button', { class: 'btn pri', onclick: () => { if (last) s.close(); else { i++; draw(); } } }, last ? T.start : T.fwd))); };
  draw(); const s = sheet(T.howTo, box, first && h('label', { class: 'stp' }, h('span', { class: 'grow' }, T.dontShow), chk));
}

/* ---------- 자동 백업 ---------- */
let autoT = 0;
function autoSoon() { clearTimeout(autoT); autoT = window.setTimeout(async () => {
  if (busy) return; await auto.run(); if (document.querySelector('.toast,.dim,.orig') || document.body.className) return; // 읽는 중에는 알리지 않는다
  const n = await auto.notice(), later = () => { auto.patch({ snooze: Date.now() + 864e5 }); };
  if (n === 'save') toast(T.backupDue, [T.save, () => { auto.saveOut().then(ok => ok && toast(T.backupSaved)).catch(e => toast(e.message)); }], later);
  if (n === 'permission') toast(T.permNeeded, [T.allow, async () => { if (await auto.folderOk(undefined, true)) { await auto.run(true); toast(T.autoAgain); } }], later);
}, 1200); }
async function autoCard() {
  const s = await auto.state(), sn = (await snaps()).reverse(), o = auto.os(), d = await auto.folder(), ok = d && await auto.folderOk(d), per = await navigator.storage?.persisted?.().catch(() => false), when = (t: number) => t ? new Date(t).toLocaleString(T.locale, { month: 'numeric', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : T.never;
  const tip = { ios: '', windows: T.tipWin, mac: T.tipMac, linux: T.tipLinux, android: T.tipAndroid }[o];
  const act = (f: () => Promise<unknown>, msg?: string) => async () => { try { const r = await f(); if (r === false) return; await route(); if (msg) toast(msg); } catch (e: any) { if (e.name !== 'AbortError') toast(e.message); } };
  return h('section', { class: 'card' }, h('h2', {}, T.autoBackup), h('label', { class: 'stp' }, h('span', { class: 'grow' }, T.autoOn), h('input', { type: 'checkbox', role: 'switch', checked: s.on, onchange: async (e: any) => { await auto.patch({ on: e.target.checked }); route(); } })),
    s.err && h('p', { class: 'err' }, s.err === 'quota' ? T.autoQuota : `${T.autoFail} ${s.err.replace(/^fail:/, '')}`),
    s.on && [h('p', { class: 'sub' }, T.snapLine(when(s.snapAt), sn.length)), h('p', { class: 'sub' }, T.snapHelp),
      auto.canFolder() ? [h('p', {}, d ? T.folderIs(d.name) : T.noFolder), h('p', { class: 'sub' }, d ? (ok ? T.folderLast(when(s.outAt)) : T.folderBlocked) : `${T.folderHelp} ${tip}`),
        d && !ok ? h('button', { class: 'btn pri', onclick: act(async () => { if (!await auto.folderOk(d, true)) return false; await auto.run(true); }, T.autoAgain) }, T.folderAllow) : h('button', { class: 'btn', onclick: act(auto.pickFolder, T.folderSet) }, d ? T.folderChange : T.folderPick), d && h('button', { class: 'btn', onclick: act(auto.dropFolder, T.folderDropped) }, T.folderDrop)]
        : [h('p', {}, o === 'ios' ? T.toFiles : T.saveFile), h('p', { class: 'sub' }, `${T.lastSaved(when(s.outAt))} ${o === 'ios' ? T.iosWhy : T.otherWhy} ${T.remind}`), h('button', { class: 'btn', disabled: !sn.length, onclick: act(auto.saveOut, T.backupSaved) }, o === 'ios' ? T.saveNowFiles : T.saveNow)],
      sn.length > 0 && h('button', { class: 'btn', onclick: () => { const w = sheet(T.restoreFrom, h('p', { class: 'sub' }, T.restoreHelp), ...sn.map(x => h('button', { class: 'btn', onclick: async () => { w.close(); if (!await ask(T.restore, T.restoreBody(when(x.at)), T.restore)) return; try { toast(T.restored(await importAll(new File([x.buf], 'b.zip')))); } catch (e: any) { toast(e.message); } } }, `${when(x.at)} · ${T.books(x.ids.length)}`))); } }, T.restoreFrom)],
    !per && navigator.storage?.persist ? h('button', { class: 'btn', onclick: async () => { const y = await navigator.storage.persist(); await route(); toast(y ? T.persistOn : T.persistNo); } }, T.persistAsk) : null);
}

fitViewport(); addEventListener('hashchange', route); history.scrollRestoration = 'manual';
globalThis.caches?.delete('voice-model').catch(() => {}); // 음성 모델 시험(0.10.2~0.10.4)에서 받은 파일을 비운다
purge(30000).catch(() => {}); initLang(async () => (await books()).length > 0).then(route);
addEventListener('dragover', e => e.preventDefault()); addEventListener('drop', e => { e.preventDefault(); const f = [...e.dataTransfer?.files || []]; if (f.length) doImport(f); });
if ('serviceWorker' in navigator && import.meta.env.PROD) navigator.serviceWorker.register('./sw.js').then(r => {
  const ask = (w: ServiceWorker) => toast(T.newVersion, [T.apply, () => { navigator.serviceWorker.addEventListener('controllerchange', () => location.reload(), { once: true }); w.postMessage('skip'); }]);
  if (r.waiting && navigator.serviceWorker.controller) ask(r.waiting);
  r.addEventListener('updatefound', () => { const w = r.installing; w?.addEventListener('statechange', () => { if (w.state === 'installed' && navigator.serviceWorker.controller) ask(w); }); });
}).catch(() => {});
