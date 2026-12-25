import './style.css';
import type { Block, Method, Plan, Ref } from './core/types.ts';
import { headingMarks, makePlan, mergeUp, parseLlm, prompts, rename, splitAt } from './core/split.ts';
import { books, delBook, getBook, getFile, getText, putBook, type Book } from './db.ts';
import { importFile, openPdf, outdated, reanalyze, renderPage } from './importer.ts';
import { hiddenNotes, noteBody } from './core/notes.ts';
import { exportAll, importAll, save } from './backup.ts';
import * as auto from './auto.ts';
import { snaps } from './db.ts';
import { fitViewport } from './viewport.ts';
import { installed, onInstallChange, promptInstall, splitStorage, STEPS, way } from './install.ts';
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
  share: 'M12 15V4M8.500 7.500L12 4l3.500 3.500M7 11H5v9h14v-9h-2', dots: 'M6 12h.01M12 12h.01M18 12h.01', add: 'M5 5h14v14H5zM12 9v6M9 12h6',
  back: 'M15 5l-7 7 7 7', next: 'M9 5l7 7-7 7', plus: 'M12 5v14M5 12h14', lib: 'M5 4h4v16H5zM10 4h4v16h-4zM15.5 5l3.8-1 3 15-3.8 1z', gear: 'M12 9a3 3 0 100 6 3 3 0 000-6zM19 12l2-1.5-2-3.5-2.4 1a7 7 0 00-1.7-1L14.5 4h-5l-.4 3a7 7 0 00-1.7 1L5 7 3 10.500 5 12l-2 1.500L5 17l2.400-1a7 7 0 001.700 1l.4 3h5l.4-3a7 7 0 001.700-1l2.400 1 2-3.500z',
  list: 'M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01', page: 'M6 3h9l4 4v14H6zM15 3v4h4', more: 'M12 6h.01M12 12h.01M12 18h.01', cut: 'M4 12h3M10.500 12h3M17 12h3M8 5l4 4 4-4M8 19l4-4 4 4', check: 'M5 12l5 5 9-10', x: 'M6 6l12 12M18 6L6 18', sort: 'M7 5v14M4 16l3 3 3-3M17 19V5M14 8l3-3 3 3',
};
const icon = (n: string) => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true'); const p = document.createElementNS(s.namespaceURI, 'path'); p.setAttribute('d', P[n]); s.append(p); return s as unknown as Node; };
const ib = (n: string, label: string, onclick: (e: Event) => void, cls = '') => h('button', { class: 'ib ' + cls, 'aria-label': label, title: label, onclick }, icon(n));
const app = document.getElementById('app')!;
const fmt = (n: number) => n >= 10000 ? `${(n / 10000).toFixed(n >= 100000 ? 0 : 1)}만자` : `${n.toLocaleString()}자`;
const mins = (n: number) => { const m = Math.max(1, Math.round(n / 600)); return m >= 60 ? `${Math.floor(m / 60)}시간${m % 60 ? ` ${m % 60}분` : ''}` : `${m}분`; };
let toastT = 0, toastAt = 0;
function toast(s: string, act?: [string, () => void], later?: () => void) { document.querySelector('.toast')?.remove(); const t = h('div', { class: 'toast', role: 'status' }, h('span', {}, s), act && h('button', { onclick: () => { t.remove(); act[1](); } }, act[0]), later && h('button', { class: 'lt', onclick: () => { t.remove(); later(); } }, '나중에')); document.body.append(t); toastAt = Date.now(); clearTimeout(toastT); if (!act) toastT = window.setTimeout(() => t.remove(), 3500); }
function sheet(title: string, ...body: Kid[]): { close: () => void; el: HTMLElement } {
  const back = document.activeElement as HTMLElement | null, close = () => { w.remove(); document.removeEventListener('keydown', esc); back?.focus?.({ preventScroll: true }); }, esc = (e: KeyboardEvent) => { if (e.key === 'Escape') close(); };
  const el = h('div', { class: 'sheet', role: 'dialog', 'aria-modal': 'true', 'aria-label': title, tabIndex: -1 }, h('div', { class: 'sheet-h' }, h('h2', {}, title), ib('x', '닫기', close)), h('div', { class: 'sheet-b' }, ...body));
  const w = h('div', { class: 'dim', onclick: (e: Event) => { if (e.target === w) close(); } }, el); document.body.append(w); document.addEventListener('keydown', esc); el.focus({ preventScroll: true }); return { close, el };
}
function ask(title: string, text: string, ok: string, danger = false): Promise<boolean> { return new Promise(r => { const s = sheet(title, h('p', { class: 'sub' }, text), h('div', { class: 'row2' }, h('button', { class: 'btn', onclick: () => { s.close(); r(false); } }, '취소'), h('button', { class: 'btn ' + (danger ? 'danger' : 'pri'), onclick: () => { s.close(); r(true); } }, ok))); }); }

/* ---------- 설정 ---------- */
const DEF = { font: 'pretendard', size: 18, lh: 1.85, pad: 22, gap: 0.9, indent: false, just: false, theme: 'dark', target: 5000, desc: false, notes: false };
type Cfg = typeof DEF; let cfg: Cfg = { ...DEF };
try { cfg = { ...DEF, ...JSON.parse(localStorage.getItem('cfg') || '{}') }; } catch { /* 기본값 사용 */ }
const setCfg = (p: Partial<Cfg>) => { cfg = { ...cfg, ...p }; try { localStorage.setItem('cfg', JSON.stringify(cfg)); } catch { /* 저장 불가 */ } paint(); };
const FONTS: [string, string, string][] = [['pretendard', '프리텐다드', "'Pretendard Variable',sans-serif"], ['ridi', '리디바탕', "'RIDIBatang',serif"], ['nanum', '나눔명조', "'Nanum Myeongjo Web',serif"], ['sys', '기본 고딕', "-apple-system,'Apple SD Gothic Neo',sans-serif"]];
const THEMES: [string, string, string, string][] = [['dark', '다크', '#17171a', '#cfcfd6'], ['black', '블랙', '#000000', '#b9b9c0'], ['sepia', '세피아', '#f3ead9', '#43382a'], ['light', '라이트', '#ffffff', '#222226']];
function paint() { const r = document.documentElement.style, f = FONTS.find(x => x[0] === cfg.font) || FONTS[0], t = THEMES.find(x => x[0] === cfg.theme) || THEMES[0]; r.setProperty('--rf', f[2]); r.setProperty('--rs', cfg.size + 'px'); r.setProperty('--rl', String(cfg.lh)); r.setProperty('--rp', cfg.pad + 'px'); r.setProperty('--rg', cfg.gap + 'em'); r.setProperty('--ri', cfg.indent ? '1em' : '0'); r.setProperty('--ra', cfg.just ? 'justify' : 'left'); r.setProperty('--rb', t[2]); r.setProperty('--rc', t[3]); r.setProperty('--rn', /sepia|light/.test(cfg.theme) ? '#5b38d6' : '#a590ff'); }
paint();

/* ---------- 읽음 기록: 블록 구간으로 저장해 다시 나눠도 유지된다 ---------- */
const addRead = (r: [number, number][], s: number, e: number): [number, number][] => { const a = [...r, [s, e] as [number, number]].sort((x, y) => x[0] - y[0]), o: [number, number][] = []; for (const x of a) { const l = o.at(-1); if (l && x[0] <= l[1]) l[1] = Math.max(l[1], x[1]); else o.push([...x]); } return o; };
const isRead = (b: Book, e: { start: number; end: number }) => b.read.some(r => r[0] <= e.start && r[1] >= e.end);
const epAt = (p: Plan, b: number) => Math.max(0, p.episodes.findIndex(e => b >= e.start && b < e.end));
const pctRead = (b: Book) => { const t = b.plan.episodes.reduce((a, e) => a + e.chars, 0) || 1; return Math.round(b.plan.episodes.filter(e => isRead(b, e)).reduce((a, e) => a + e.chars, 0) / t * 100); };
const cover = (b: Book, cls = '') => h('div', { class: 'cover ' + cls }, b.cover ? h('img', { src: b.cover, alt: '', loading: 'lazy' }) : h('span', {}, b.title));
const USED: Record<string, string> = { outline: '파일 목차', headings: '제목 감지', length: '글자 수', llm: 'AI 결과', manual: '직접 편집' };

/* ---------- 라우터 ---------- */
let leave: (() => void) | null = null, tick = 0; const scrolls = new Map<string, number>(); let lastHash = '';
const go = (x: string) => { location.hash = x; };
async function route() {
  leave?.(); leave = null; if (lastHash) scrolls.set(lastHash, scrollY); const cur = location.hash || '#/'; lastHash = cur; const my = ++tick;
  document.querySelectorAll('.dim,.orig').forEach(d => d.remove()); if (Date.now() - toastAt > 1000 && !document.querySelector('.toast button')) document.querySelector('.toast')?.remove();
  const [, v, id, x] = cur.split('/'); let el: HTMLElement | null = null;
  try {
    if (v === 'b' && id) { const b = await getBook(id); if (b) el = x === 'edit' ? await viewEdit(b) : viewBook(b); }
    else if (v === 'r' && id) { const b = await getBook(id), t = b && await getText(id); if (b && t && b.plan.episodes[+x]) { if (my !== tick) return; viewReader(b, t, +x); return; } }
    else if (v === 'settings') el = await viewSettings();
    if (!el) { if (v) { history.replaceState(null, '', '#/'); lastHash = '#/'; } el = await viewLib(); }
  } catch (e: any) { el = h('main', { class: 'pg' }, h('p', { class: 'empty' }, '저장소를 열지 못했습니다. 사생활 보호 모드라면 일반 모드에서 열어 주세요. ' + (e?.message || ''))); }
  if (my !== tick) return; document.body.className = ''; app.replaceChildren(el); scrollTo(0, scrolls.get(lastHash) || 0); autoSoon();
  if (el.classList.contains('lib')) firstTour();
}
const tabs = (on: string) => h('nav', { class: 'tabs' }, h('a', { href: '#/', class: on === 'lib' ? 'on' : '' }, icon('lib'), '서재'), h('a', { href: '#/settings', class: on === 'set' ? 'on' : '' }, icon('gear'), '설정'));

/* ---------- 서재 ---------- */
let filter = 0;
async function viewLib() {
  const all = (await books()).sort((a, b) => (b.opened || b.added) - (a.opened || a.added)), last = all.find(b => b.opened && b.pos);
  const shown = all.filter(b => !filter || (filter === 1 ? pctRead(b) < 100 && b.opened : pctRead(b) === 100));
  return h('main', { class: 'pg lib' }, h('header', { class: 'top' }, h('h1', { class: 'logo' }, '한편씩'), h('button', { class: 'btn pri sm', onclick: pick }, icon('plus'), '책 추가')), installBar(), redoBar(all),
    last && (() => { const i = epAt(last.plan, last.pos!.b), e = last.plan.episodes[i]; return h('a', { class: 'hero', href: `#/r/${last.id}/${i}` }, cover(last), h('div', { class: 'grow' }, h('small', {}, '이어보기'), h('strong', {}, last.title), h('span', { class: 'ep' }, `EP.${i + 1}`), h('span', { class: 'sub clip' }, e.title), h('div', { class: 'bar' }, h('i', { style: `width:${pctRead(last)}%` })))); })(),
    all.length ? h('div', { class: 'chips' }, ['전체', '읽는 중', '완독'].map((t, i) => h('button', { class: i === filter ? 'on' : '', 'aria-pressed': String(i === filter), onclick: () => { filter = i; route(); } }, t))) : null,
    all.length ? shown.length ? h('div', { class: 'grid' }, shown.map(b => h('a', { href: `#/b/${b.id}`, class: 'cell' }, cover(b), h('strong', { class: 'clip2' }, b.title), h('span', { class: 'sub' }, `${b.plan.episodes.length}화 · ${pctRead(b)}%`)))) : h('p', { class: 'empty' }, '해당하는 책이 없습니다.')
      : h('div', { class: 'empty' }, h('strong', {}, '아직 책이 없습니다'), h('p', {}, 'PDF를 넣으면 회차로 나눠 드립니다.', h('br'), '파일은 이 기기 밖으로 나가지 않습니다.'), h('button', { class: 'btn pri', onclick: pick }, '첫 책 추가하기'), h('p', { class: 'sub' }, 'PDF · EPUB · DOCX · TXT')), tabs('lib'));
}
function chooseFile(accept: string, multi: boolean, cb: (f: File[]) => void) { const i = h('input', { type: 'file', accept, multiple: multi, style: 'display:none' }) as HTMLInputElement; i.addEventListener('change', () => { const f = [...i.files || []]; i.remove(); if (f.length) cb(f); }); document.body.append(i); i.click(); }
const pick = () => chooseFile('.pdf,.epub,.docx,.txt,application/pdf,application/epub+zip', true, doImport);
let busy = false;
async function doImport(fs: File[]) {
  if (busy) return; busy = true; const msg = h('p', {}, '준비 중'), bar = h('i', { style: 'width:0' }), w = h('div', { class: 'dim busy', role: 'status' }, h('div', { class: 'card' }, h('div', { class: 'sub clip nm' }), msg, h('div', { class: 'bar' }, bar))); document.body.append(w);
  let ok: Book | null = null; const errs: string[] = [];
  for (const f of fs) { w.querySelector('.nm')!.textContent = f.name; try { const r = await importFile(f, cfg.target, (s, p) => { msg.textContent = s; if (p !== undefined) bar.style.width = p * 100 + '%'; }); ok = r.book; if (fs.length === 1) toast(r.redone ? '이미 있던 책을 새 방식으로 다시 분석했습니다.' : r.dup ? '이미 서재에 있는 책입니다.' : `${r.book.plan.episodes.length}화로 나눴습니다. (${USED[r.book.plan.used]} 기준)`); } catch (e: any) { errs.push(`${f.name}: ${e.name === 'QuotaExceededError' ? '저장 공간이 부족합니다.' : e.message}`); } }
  w.remove(); busy = false; navigator.storage?.persist?.().catch(() => {});
  if (fs.length === 1 && ok) go(`#/b/${ok.id}`); else await route();
  if (errs.length) sheet('추가하지 못한 파일', ...errs.map(e => h('p', { class: 'sub' }, e))); else if (fs.length > 1) toast(`${fs.length}권을 추가했습니다.`);
}

/* ---------- 다시 분석 ---------- */
async function redo(list: Book[]) {
  if (busy) return; const manual = list.filter(b => /manual|llm/.test(b.plan.used)), big = list.reduce((a, b) => a + b.pages, 0);
  if (!await ask('다시 분석', `저장된 원본에서 ${list.length > 1 ? `${list.length}권의 ` : ''}본문을 다시 읽습니다. 책을 다시 넣을 필요는 없고, 읽던 위치와 읽은 회차는 옮겨집니다.${manual.length ? ' 직접 고치거나 AI로 나눈 회차 구성은 자동 분편으로 바뀝니다.' : ''}${big > 600 ? ' 쪽수가 많아 시간이 조금 걸립니다. 끝날 때까지 앱을 열어 두세요.' : ''}`, '다시 분석')) return;
  busy = true; await auto.run(true); const msg = h('p', {}, '준비 중'), bar = h('i', { style: 'width:0' }), nm = h('div', { class: 'sub clip' }), w = h('div', { class: 'dim busy', role: 'status' }, h('div', { class: 'card' }, nm, msg, h('div', { class: 'bar' }, bar))); document.body.append(w);
  const lost: string[] = []; let ok = 0, wake: any = null; try { wake = await (navigator as any).wakeLock?.request('screen'); } catch { /* 없어도 진행 */ }
  for (const [k, b] of list.entries()) { nm.textContent = `${list.length > 1 ? `${k + 1}/${list.length} ` : ''}${b.title}`; try { await reanalyze(b, (s, p) => { msg.textContent = s; if (p !== undefined) bar.style.width = p * 100 + '%'; }); ok++; } catch (e: any) { lost.push(e.message === 'NOFILE' ? `${b.title}: 저장된 원본이 없습니다. 같은 파일을 책 추가로 넣으면 다시 분석합니다.` : `${b.title}: ${e.message}`); } }
  wake?.release?.(); w.remove(); busy = false; await route(); if (lost.length) sheet('다시 분석하지 못한 책', ...lost.map(e => h('p', { class: 'sub' }, e))); else toast(`${ok > 1 ? `${ok}권을 ` : ''}다시 분석했습니다.`);
}
const NEWS = '주석을 눌러 보고, 줄 끝에서 끊긴 단어를 바로잡습니다';
function redoBar(all: Book[]) {
  const l = all.filter(b => outdated(b) && b.kind === 'pdf'); if (!l.length || flag('noredo2')) return null;
  const el = h('div', { class: 'inst' }, h('span', { class: 'grow' }, h('strong', {}, `책 ${l.length}권을 새로 읽을 수 있습니다`), h('span', { class: 'sub' }, NEWS)), h('button', { class: 'btn pri sm', onclick: () => redo(l) }, '모두 다시 분석'), ib('x', '알림 닫기', () => { flag('noredo2', true); el.remove(); })); return el;
}

/* ---------- 작품 홈 ---------- */
function viewBook(b: Book) {
  const eps = b.plan.episodes, cur = b.pos ? epAt(b.plan, b.pos.b) : -1, list = h('ol', { class: 'eps' });
  const fill = () => list.replaceChildren(...(cfg.desc ? [...eps.keys()].reverse() : [...eps.keys()]).map(i => { const e = eps[i], rd = isRead(b, e); return h('li', {}, h('a', { href: `#/r/${b.id}/${i}`, class: (rd ? 'rd ' : '') + (i === cur ? 'cur' : ''), 'aria-current': i === cur ? 'true' : null }, h('span', { class: 'ep' }, `EP.${i + 1}`), h('span', { class: 'grow' }, h('strong', { class: 'clip2' }, e.title), h('span', { class: 'sub' }, `${fmt(e.chars)} · ${mins(e.chars)}`)), i === cur ? h('em', {}, '읽는 중') : rd ? h('em', { class: 'ok', 'aria-label': '읽음' }, icon('check')) : null)); }));
  fill(); const srt = h('button', { class: 'txt', onclick: () => { setCfg({ desc: !cfg.desc }); lab.textContent = cfg.desc ? '최신화부터' : '첫화부터'; fill(); } }, icon('sort')), lab = h('span', {}, cfg.desc ? '최신화부터' : '첫화부터'); srt.append(lab);
  const menu = () => { const ti = h('input', { value: b.title, 'aria-label': '제목' }) as HTMLInputElement, au = h('input', { value: b.author, 'aria-label': '저자', placeholder: '저자' }) as HTMLInputElement; const s = sheet('책 정보', h('label', {}, '제목', ti), h('label', {}, '저자', au), h('button', { class: 'btn pri', onclick: async () => { b.title = ti.value.trim() || b.title; b.author = au.value.trim(); await putBook(b); s.close(); route(); } }, '저장'), h('button', { class: 'btn', onclick: () => { s.close(); redo([b]); } }, '본문 다시 분석'), h('button', { class: 'btn', onclick: async () => { s.close(); if (await ask('읽은 기록 지우기', '이 책의 읽은 회차와 이어보기 위치를 지웁니다.', '지우기')) { b.read = []; b.pos = null; await putBook(b); route(); } } }, '읽은 기록 지우기'), h('button', { class: 'btn danger', onclick: async () => { s.close(); if (await ask('책 삭제', `"${b.title}"을 이 기기에서 삭제합니다. 되돌릴 수 없습니다.`, '삭제', true)) { await delBook(b.id); go('#/'); } } }, '책 삭제')); };
  return h('main', { class: 'pg book' }, h('header', { class: 'top flo' }, ib('back', '서재로', () => go('#/')), h('span', { class: 'grow' }), ib('more', '책 정보와 삭제', menu)),
    h('section', { class: 'bh' }, b.cover && h('div', { class: 'bg', style: `background-image:url("${b.cover}")` }), cover(b, 'lg'), h('div', { class: 'grow' }, h('h1', {}, b.title), b.author && h('p', {}, b.author), h('p', { class: 'sub' }, `총 ${eps.length}화 · ${fmt(b.chars)}`), h('p', { class: 'sub' }, `다 읽는 데 약 ${mins(b.chars)}`), h('div', { class: 'tags' }, h('span', {}, b.kind.toUpperCase()), b.pages ? h('span', {}, `${b.pages}쪽`) : null, h('span', {}, USED[b.plan.used])))),
    outdated(b) && h('div', { class: 'inst' }, h('span', { class: 'grow' }, h('strong', {}, '새 분석 방식이 있습니다'), h('span', { class: 'sub' }, NEWS)), h('button', { class: 'btn pri sm', onclick: () => redo([b]) }, '다시 분석')),
    b.warnings.map(w => h('p', { class: 'warn' }, w)),
    h('div', { class: 'cta' }, h('a', { class: 'btn pri', href: `#/r/${b.id}/${Math.max(0, cur)}` }, cur < 0 ? '첫화 보기' : `EP.${cur + 1} 이어보기`), h('a', { class: 'btn', href: `#/b/${b.id}/edit` }, icon('cut'), '분편 조정')),
    h('div', { class: 'lh' }, h('h2', {}, `회차 `, h('b', {}, eps.length)), srt), list);
}

/* ---------- 분편 조정 ---------- */
async function viewEdit(b: Book) {
  const blocks = await getText(b.id) || [], doc = { blocks, outline: b.outline }, hasO = new Set(b.outline.map(o => o.b)).size > 1, nh = headingMarks(blocks).length;
  const list = h('ol', { class: 'eps edit' }), sum = h('p', { class: 'sub' }), opts = h('div', { class: 'opts' });
  const set = async (p: Plan) => { b.plan = p; await putBook(b); draw(); };
  const re = async (m: Method, target = b.plan.target, depth = b.plan.depth) => { if (/manual|llm/.test(b.plan.used) && !await ask('다시 나누기', '직접 고친 회차나 AI 결과가 사라집니다. 읽던 위치는 유지됩니다.', '다시 나누기')) { draw(); return; } await set(makePlan(doc, m, target, depth)); };
  const M: [Method, string, boolean][] = [['auto', '자동', true], ['outline', '파일 목차', hasO], ['headings', '제목 감지', nh > 1], ['length', '글자 수', true]];
  function draw() {
    const p = b.plan, marks = p.used === 'outline' ? b.outline : p.used === 'headings' ? headingMarks(blocks) : [], lvs = [...new Set(marks.map(m => m.lv))].sort();
    const out = h('output', {}, `약 ${p.target.toLocaleString()}자`);
    opts.replaceChildren(h('div', { class: 'seg' }, M.map(([m, t, en]) => h('button', { disabled: !en, class: p.method === m ? 'on' : '', 'aria-pressed': String(p.method === m), onclick: () => re(m, p.target, 0) }, t))),
      h('label', { class: 'rng' }, h('span', {}, '한 화 길이 ', out), h('input', { type: 'range', min: 1500, max: 15000, step: 500, value: p.target, oninput: (e: any) => { out.textContent = `약 ${(+e.target.value).toLocaleString()}자`; }, onchange: (e: any) => { setCfg({ target: +e.target.value }); re(/manual|llm/.test(p.method) ? 'auto' : p.method, +e.target.value); } })),
      lvs.length > 1 ? h('div', { class: 'seg' }, [0, ...lvs].map(d => h('button', { class: p.depth === d ? 'on' : '', 'aria-pressed': String(p.depth === d), onclick: () => re(p.method, p.target, d) }, d ? `${d}단계까지` : '깊이 자동'))) : '' as any,
      h('button', { class: 'btn', onclick: llm }, 'AI로 나누기'));
    sum.textContent = `${USED[p.used]} 기준 · 총 ${p.episodes.length}화. 회차를 누르면 이름 변경, 합치기, 나누기를 할 수 있습니다.`;
    list.replaceChildren(...p.episodes.map((e, i) => h('li', {}, h('button', { onclick: () => one(i) }, h('span', { class: 'ep' }, `EP.${i + 1}`), h('span', { class: 'grow' }, h('strong', { class: 'clip2' }, e.title), h('span', { class: 'sub clip' }, `${fmt(e.chars)}${blocks[e.start]?.pg !== undefined ? ` · ${blocks[e.start].pg! + 1}쪽부터` : ''}`)), icon('more')))));
  }
  function one(i: number) {
    const e = b.plan.episodes[i], n = h('input', { value: e.title, 'aria-label': '회차 제목' }) as HTMLInputElement;
    const s = sheet(`EP.${i + 1}`, h('label', {}, '제목', n), h('button', { class: 'btn pri', onclick: () => { s.close(); set(rename(b.plan, blocks, i, n.value.trim() || e.title)); } }, '제목 저장'), i > 0 && h('button', { class: 'btn', onclick: () => { s.close(); set(mergeUp(b.plan, blocks, i)); } }, '앞 회차에 합치기'), h('button', { class: 'btn', onclick: () => { s.close(); cutAt(i); } }, '이 안에서 나누기'));
  }
  function cutAt(i: number) {
    const e = b.plan.episodes[i], rows: HTMLElement[] = []; for (let k = e.start + 1; k < e.end; k++) { const x = blocks[k]; rows.push(h('button', { class: 'cutrow' + (x.t === 'h' ? ' hd' : ''), onclick: () => { s.close(); set(splitAt(b.plan, blocks, i, k, x.t === 'h' ? x.s.slice(0, 80) : `${e.title.replace(/\s*\(\d+\/\d+\)$/, '')} (이어서)`)); } }, x.s.slice(0, 90))); }
    const s = sheet('어느 문단부터 새 회차로 할까요?', ...rows);
  }
  function llm() {
    let big = false; const parts = h('div', { class: 'parts' }), ta = h('textarea', { rows: 5, placeholder: '{"starts":[{"b":12,"t":"제1장 …"}]}', 'aria-label': 'AI가 출력한 JSON' }) as HTMLTextAreaElement, er = h('p', { class: 'err', role: 'alert' });
    const fill = () => { const ps = prompts(b.title, blocks, big ? 30000 : 2000); parts.replaceChildren(h('div', { class: 'seg' }, ['작은 로컬 모델', '큰 모델'].map((t, k) => h('button', { class: +big === k ? 'on' : '', onclick: () => { big = !!k; fill(); } }, t))), ...ps.map((p, k) => h('button', { class: 'btn', onclick: async (ev: any) => { try { await navigator.clipboard.writeText(p); ev.target.textContent = `복사됨 (${k + 1}/${ps.length})`; } catch { sheet('프롬프트', h('textarea', { rows: 12, readOnly: true, value: p })); } } }, `프롬프트 복사 (${k + 1}/${ps.length})`))); }; fill();
    const s = sheet('AI로 나누기', h('p', { class: 'sub' }, '제목일 수 있는 줄만 프롬프트로 만듭니다. LLM Hub 같은 앱에 붙여넣고, 나온 JSON을 아래에 넣으세요. 프롬프트가 여러 개면 결과를 모두 이어 붙이면 됩니다.'), parts, h('label', {}, 'AI 결과 (JSON)', ta), h('button', { class: 'btn', onclick: () => chooseFile('.json,.txt,application/json', true, async fs => { ta.value += (await Promise.all(fs.map(f => f.text()))).join('\n'); }) }, 'JSON 파일 열기'), er, h('button', { class: 'btn pri', onclick: () => { try { const m = parseLlm(ta.value, blocks); s.close(); set(makePlan(doc, 'llm', b.plan.target, 0, m)); toast(`AI가 고른 ${m.length}곳을 기준으로 나눴습니다.`); } catch (e: any) { er.textContent = e.message; } } }, '적용'));
  }
  draw(); return h('main', { class: 'pg' }, h('header', { class: 'top' }, ib('back', '작품으로', () => go(`#/b/${b.id}`)), h('h1', { class: 'clip grow' }, '분편 조정')), opts, sum, list);
}

/* ---------- 뷰어 ---------- */
let pdfCache: { id: string; pdf: any } | null = null;
function viewReader(b: Book, blocks: Block[], i: number) {
  const eps = b.plan.episodes, e = eps[i], art = h('article', { class: 'txtb' }); document.body.className = 'reading';
  const first = blocks[e.start], skip = first?.t === 'h' && e.title.startsWith(first.s.slice(0, 20)) ? e.start + 1 : e.start;
  const nodes: [number, HTMLElement][] = [];
  const linked = hiddenNotes(blocks), only = blocks.slice(skip, e.end).every((x, k) => linked.has(skip + k) || x.t === 'h'), hideNotes = !cfg.notes && !only; // 주석만 모인 회차는 그대로 보여준다
  const note = (r: Ref) => { const list = blocks.slice(r.n!, r.m ?? r.n! + 1); sheet(`주석 ${r.l.replace(/[()[\]]/g, '')}`, h('div', { class: 'fnb' }, list.map((x, k) => h('p', {}, noteBody(x.s, k === 0))))); };
  const text = (x: Block): Kids => { if (!x.r?.length) return x.s; const o: Kid[] = []; let q = 0; for (const r of x.r) { o.push(x.s.slice(q, r.a)); q = r.a; o.push(r.n === undefined ? h('sup', { class: 'fn' }, r.l) : h('button', { class: 'fn', 'aria-label': `주석 ${r.l} 보기`, onclick: (ev: Event) => { ev.stopPropagation(); note(r); } }, r.l)); } o.push(x.s.slice(q)); return o; };
  for (let k = skip; k < e.end; k++) { if (hideNotes && linked.has(k)) continue; const x = blocks[k], n = h(x.t === 'h' ? 'h3' : 'p', { class: x.t }, text(x)); nodes.push([k, n]); art.append(n); }
  const nav = (d: number) => { const j = i + d; if (j < 0) return toast('첫 회차입니다.'); if (j >= eps.length) return toast('마지막 회차입니다.'); if (d > 0) done(); target = j; location.replace(`#/r/${b.id}/${j}`); };
  let target = -1;
  const bar = h('i', {}), pctEl = h('span', {}, '0%');
  const top = h('header', { class: 'rt' }, ib('back', '회차 목록으로', () => { flush(); location.replace(`#/b/${b.id}`); }), h('div', { class: 'grow' }, h('strong', { class: 'clip' }, e.title), h('span', { class: 'sub clip' }, `EP.${i + 1} · ${b.title}`)), b.file && ib('page', '원본 쪽 보기', () => original()));
  const bot = h('footer', { class: 'rb' }, h('div', { class: 'bar' }, bar), h('div', { class: 'rbn' }, h('button', { onclick: () => nav(-1), disabled: i === 0 }, icon('back'), '이전화'), h('button', { onclick: toc }, icon('list'), '목록'), pctEl, h('button', { onclick: opts }, icon('gear'), '설정'), h('button', { onclick: () => nav(1), disabled: i === eps.length - 1 }, '다음화', icon('next'))));
  const end = h('section', { class: 'fin' }, h('p', { class: 'sub' }, `EP.${i + 1} 끝`), i < eps.length - 1 ? h('button', { class: 'btn pri nx', onclick: () => nav(1) }, h('span', { class: 'grow' }, h('small', {}, `다음화 EP.${i + 2}`), h('strong', { class: 'clip' }, eps[i + 1].title)), icon('next')) : h('p', {}, '마지막 회차입니다.'), h('button', { class: 'btn', onclick: () => { flush(); location.replace(`#/b/${b.id}`); } }, '회차 목록'));
  const root = h('main', { class: 'rd-pg' }, top, h('div', { class: 'rh' }, h('span', {}, `EP.${i + 1}`), h('h1', {}, e.title)), art, end, bot);
  app.replaceChildren(root);
  const ui = (on: boolean) => document.body.classList.toggle('ui', on); ui(true); let hide = window.setTimeout(() => ui(false), 2200);
  art.addEventListener('click', () => { if (String(getSelection())) return; clearTimeout(hide); ui(!document.body.classList.contains('ui')); });
  const here = () => { const y = 80; let lo = 0, hi = nodes.length - 1; while (lo < hi) { const m = (lo + hi) >> 1; nodes[m][1].getBoundingClientRect().bottom > y ? hi = m : lo = m + 1; } const n = nodes[lo]; if (!n) return { b: e.start, f: 0 }; const r = n[1].getBoundingClientRect(); return { b: n[0], f: Math.min(1, Math.max(0, (y - r.top) / (r.height || 1))) }; };
  let t = 0, dead = false, ready = false, ly = 0, quiet = 0;
  const done = () => { b.read = addRead(b.read, e.start, e.end); };
  const flush = () => { if (dead || !ready) return; b.pos = here(); b.opened = Date.now(); putBook(b); };
  const prog = () => { const a = art.getBoundingClientRect(), p = Math.min(1, Math.max(0, (innerHeight - a.top) / a.height)); bar.style.width = p * 100 + '%'; pctEl.textContent = Math.round(p * 100) + '%'; if (ready && p >= 0.995 && !isRead(b, e)) done(); };
  const onS = () => { prog(); if (performance.now() < quiet) ly = scrollY; else if (ready && Math.abs(scrollY - ly) > 40) { if (scrollY > ly) { clearTimeout(hide); ui(false); } ly = scrollY; } clearTimeout(t); t = window.setTimeout(flush, 400); };
  const onV = () => { if (document.visibilityState === 'hidden') flush(); }, onK = (k: KeyboardEvent) => { if (document.querySelector('.dim')) return; if (k.key === 'ArrowLeft') nav(-1); if (k.key === 'ArrowRight') nav(1); };
  addEventListener('scroll', onS, { passive: true }); document.addEventListener('visibilitychange', onV); addEventListener('pagehide', flush); addEventListener('keydown', onK);
  leave = () => { clearTimeout(t); clearTimeout(hide); if (target >= 0) { b.pos = { b: eps[target].start, f: 0 }; b.opened = Date.now(); putBook(b); } else flush(); dead = true; removeEventListener('scroll', onS); document.removeEventListener('visibilitychange', onV); removeEventListener('pagehide', flush); removeEventListener('keydown', onK); document.body.className = ''; };
  const restore = (p: { b: number; f: number }) => { const n = nodes.find(x => x[0] >= p.b)?.[1]; if (n && p.b > skip) { const r = n.getBoundingClientRect(); scrollTo(0, scrollY + r.top + r.height * p.f - 80); } else scrollTo(0, 0); ly = scrollY; };
  const at = b.pos && b.pos.b >= e.start && b.pos.b < e.end ? { ...b.pos } : null;
  scrollTo(0, 0); const begin = () => { if (dead) return; if (at) restore(at); ly = scrollY; ready = true; prog(); flush(); };
  (document.fonts?.ready ?? Promise.resolve()).then(() => requestAnimationFrame(begin));
  const keep = (f: () => void) => { quiet = performance.now() + 500; const p = here(); f(); requestAnimationFrame(() => restore(p)); };
  function toc() { const s = sheet(`회차 ${eps.length}`, h('ol', { class: 'eps' }, eps.map((x, k) => h('li', {}, h('button', { class: (isRead(b, x) ? 'rd ' : '') + (k === i ? 'cur' : ''), onclick: () => { s.close(); if (k !== i) { target = k; location.replace(`#/r/${b.id}/${k}`); } } }, h('span', { class: 'ep' }, `EP.${k + 1}`), h('strong', { class: 'grow clip' }, x.title)))))); s.el.querySelector('.cur')?.scrollIntoView({ block: 'center' }); }
  function opts() {
    const body = h('div', { class: 'ro' }), step = (lab: string, val: string, dn: () => void, up: () => void) => h('div', { class: 'stp' }, h('span', { class: 'grow' }, lab), h('button', { 'aria-label': lab + ' 줄이기', onclick: () => { keep(dn); draw(); } }, '−'), h('b', {}, val), h('button', { 'aria-label': lab + ' 늘리기', onclick: () => { keep(up); draw(); } }, '+')), cl = (v: number, a: number, z: number) => Math.min(z, Math.max(a, +v.toFixed(2)));
    const draw = () => body.replaceChildren(h('div', { class: 'ths' }, THEMES.map(([k, n, bg, fg]) => h('button', { style: `background:${bg};color:${fg}`, class: cfg.theme === k ? 'on' : '', 'aria-pressed': String(cfg.theme === k), onclick: () => { setCfg({ theme: k }); draw(); } }, n))), h('div', { class: 'fts' }, FONTS.map(([k, n, f]) => h('button', { style: `font-family:${f}`, class: cfg.font === k ? 'on' : '', 'aria-pressed': String(cfg.font === k), onclick: () => { keep(() => setCfg({ font: k })); draw(); } }, n))),
      step('글자 크기', String(cfg.size), () => setCfg({ size: cl(cfg.size - 1, 12, 34) }), () => setCfg({ size: cl(cfg.size + 1, 12, 34) })), step('줄 간격', cfg.lh.toFixed(2), () => setCfg({ lh: cl(cfg.lh - .1, 1.3, 2.8) }), () => setCfg({ lh: cl(cfg.lh + .1, 1.3, 2.8) })), step('문단 간격', cfg.gap.toFixed(1), () => setCfg({ gap: cl(cfg.gap - .3, 0, 3) }), () => setCfg({ gap: cl(cfg.gap + .3, 0, 3) })), step('좌우 여백', String(cfg.pad), () => setCfg({ pad: cl(cfg.pad - 4, 6, 60) }), () => setCfg({ pad: cl(cfg.pad + 4, 6, 60) })),
      ...([['indent', '첫 줄 들여쓰기'], ['just', '양쪽 맞춤']] as const).map(([k, n]) => h('label', { class: 'stp' }, h('span', { class: 'grow' }, n), h('input', { type: 'checkbox', checked: cfg[k], onchange: () => keep(() => setCfg({ [k]: !cfg[k] })) }))));
    draw(); sheet('보기 설정', body, linked.size > 0 && h('label', { class: 'stp' }, h('span', { class: 'grow' }, '각주를 본문 사이에도 표시'), h('input', { type: 'checkbox', checked: cfg.notes, onchange: () => { flush(); setCfg({ notes: !cfg.notes }); route(); } })));
  }
  async function original() {
    let n = (blocks[here().b]?.pg ?? 0) + 1, z = 1, my = 0; const box = h('div', { class: 'ob' }, '원본을 여는 중'), lab = h('span', {}, '');
    const w = h('div', { class: 'orig', role: 'dialog', 'aria-label': '원본 쪽' }, h('header', {}, ib('x', '닫기', () => w.remove()), h('span', { class: 'grow' }), ib('back', '앞쪽', () => { if (n > 1) { n--; show(); } }), lab, ib('next', '뒤쪽', () => { if (n < b.pages) { n++; show(); } }), h('span', { class: 'grow' }), h('button', { class: 'btn sm', onclick: () => { z = z === 1 ? 2 : 1; show(); } }, '확대')), box); document.body.append(w);
    const show = async () => { const k = ++my; lab.textContent = `${n} / ${b.pages}`; try { if (pdfCache?.id !== b.id) { pdfCache?.pdf.loadingTask.destroy(); pdfCache = null; const f = await getFile(b.id); if (!f) throw 0; pdfCache = { id: b.id, pdf: await openPdf(f) }; } const c = await renderPage(pdfCache.pdf, n, Math.min(2400, innerWidth * z * Math.min(devicePixelRatio, z === 1 ? 3 : 2))); if (k !== my) return; c.style.width = z * 100 + '%'; box.replaceChildren(c); } catch { box.textContent = '원본을 열지 못했습니다.'; } }; show();
  }
}

/* ---------- 설정 ---------- */
async function viewSettings() {
  const est = await navigator.storage?.estimate?.().catch(() => null), per = await navigator.storage?.persisted?.().catch(() => false), inc = h('input', { type: 'checkbox' }) as HTMLInputElement;
  const mb = (n = 0) => n > 1e9 ? (n / 1e9).toFixed(1) + 'GB' : Math.round(n / 1e6) + 'MB';
  return h('main', { class: 'pg' }, h('header', { class: 'top' }, h('h1', {}, '설정')),
    h('section', { class: 'card' }, h('h2', {}, '사용법'), !installed() && h('button', { class: 'btn pri', onclick: install }, '앱 설치'), h('button', { class: 'btn', onclick: () => tour() }, '사용법 보기')),
    await autoCard(),
    h('section', { class: 'card' }, h('h2', {}, '직접 백업'), h('p', { class: 'sub' }, '본문, 회차 구성, 읽은 위치를 파일 하나로 저장합니다. 기기를 옮길 때도 이 파일을 쓰세요.'), h('label', { class: 'stp' }, h('span', { class: 'grow' }, '원본 PDF도 포함 (용량이 커집니다)'), inc),
      h('div', { class: 'row2' }, h('button', { class: 'btn pri', onclick: async (e: any) => { const t = e.currentTarget; t.disabled = true; try { const bl = await exportAll(inc.checked); const nm = `hanpyeon-${new Date().toISOString().slice(0, 10)}.zip`; const s = sheet('백업 준비 완료', h('p', { class: 'sub' }, `${nm} · ${mb(bl.size) === '0MB' ? '1MB 미만' : mb(bl.size)}`), h('button', { class: 'btn pri', onclick: async () => { s.close(); if (await save(bl, nm)) await auto.markOut(); } }, '파일로 저장')); } catch (x: any) { toast('백업하지 못했습니다. ' + x.message); } t.disabled = false; } }, '백업 만들기'), h('button', { class: 'btn', onclick: () => chooseFile('.zip,application/zip', false, async ([f]) => { if (!await ask('백업 불러오기', '같은 책이 있으면 백업의 회차 구성과 읽은 위치로 바뀝니다.', '불러오기')) return; try { toast(`${await importAll(f)}권을 불러왔습니다.`); } catch (x: any) { toast(x.message); } }) }, '불러오기'))),
    h('section', { class: 'card' }, h('h2', {}, '저장 공간'), h('p', { class: 'sub' }, `${mb(est?.usage)} 사용 중 · ${per ? '자동 삭제 방지됨' : '기기 공간이 부족하면 지워질 수 있으니 백업해 두세요.'}`), h('p', { class: 'sub' }, '책과 기록은 이 기기에만 저장되며 서버로 보내지 않습니다.')),
    h('section', { class: 'card' }, h('h2', {}, '라이선스'), h('p', { class: 'sub' }, `한편씩 ${__VERSION__}`), h('p', { class: 'sub' }, '© 2026 William Dongyeon Kim · Apache License 2.0'), h('p', { class: 'sub' }, '글꼴: 프리텐다드, 리디바탕, 나눔명조 (SIL OFL 1.1)'), h('button', { class: 'btn', onclick: async () => { const t = await fetch('./notices.txt').then(r => r.text()).catch(() => '고지문을 열지 못했습니다.'); sheet('오픈소스 고지', h('pre', { class: 'lic' }, t)); } }, '오픈소스 고지 보기')), tabs('set'));
}

/* ---------- 설치와 사용법 ---------- */
const flag = (k: string, v?: boolean): boolean => { try { if (v === undefined) return localStorage.getItem(k) === '1'; v ? localStorage.setItem(k, '1') : localStorage.removeItem(k); } catch { /* 저장 불가 */ } return !!v; };
const rich = (s: string) => s.split(/(\{\w+\})/).map(x => { const m = x.match(/^\{(\w+)\}$/); return m ? h('span', { class: 'ii' }, icon(m[1] === 'more' ? 'dots' : m[1])) : x; });
function guide(): Kid[] {
  const w = way(); if (w === 'prompt') return [];
  return [h('ol', { class: 'steps' }, STEPS[w].map(s => h('li', {}, h('span', {}, rich(s))))), w === 'inapp' && h('button', { class: 'btn', onclick: async (e: any) => { try { await navigator.clipboard.writeText(location.origin + location.pathname); e.target.textContent = '주소를 복사했습니다'; } catch { e.target.textContent = location.host; } } }, '주소 복사'), splitStorage() && h('p', { class: 'warn' }, '브라우저에 넣은 책은 설치한 앱에 보이지 않습니다. 먼저 설치하고, 책은 앱에서 넣으세요.')].filter(Boolean) as Kid[];
}
/** 지원하는 브라우저에서는 바로 설치 창을, 아니면 순서를 보여준다 */
async function install() { if (way() === 'prompt') { if (await promptInstall()) toast('설치했습니다. 홈 화면이나 앱 목록에서 열 수 있습니다.'); return; } sheet('앱 설치', ...guide()); }
function installBar() {
  if (installed() || flag('noinstall')) return null;
  const el = h('div', { class: 'inst' }, h('span', { class: 'grow' }, h('strong', {}, '앱으로 설치하기'), h('span', { class: 'sub' }, '전체 화면으로, 오프라인에서도 읽습니다')), h('button', { class: 'btn pri sm', onclick: install }, '설치'), ib('x', '설치 안내 닫기', () => { flag('noinstall', true); el.remove(); })); return el;
}
onInstallChange(() => { if (installed() || /^#?\/?$/.test(location.hash)) { if (!document.querySelector('.dim') && !document.body.className) route(); } });
let toured = false;
async function firstTour() { if (toured || flag('notour') || document.querySelector('.dim') || (await books()).length) return; toured = true; flag('notour', true); tour(true); }
function tour(first = false) {
  const rows = (...r: [string, string][]) => h('div', { class: 'demo', 'aria-hidden': 'true' }, r.map(([a, b]) => h('div', {}, h('span', { class: 'ep' }, a), h('span', {}, b))));
  type Step = { t: string; b: () => Kid[] };
  const steps: Step[] = [
    { t: '책을 한 편씩 읽으세요', b: () => [rows(['EP.1', '제1장 (1/3)'], ['EP.2', '제1장 (2/3)'], ['EP.3', '제1장 (3/3)']), h('p', {}, '긴 PDF나 EPUB을 5~10분짜리 회차로 나눠 연재물처럼 읽습니다.'), h('p', { class: 'sub' }, '책은 이 기기에만 저장되고 서버로 보내지 않습니다.')] },
    ...(installed() ? [] : [{ t: '먼저 앱으로 설치하세요', b: () => way() === 'prompt' ? [h('p', {}, '버튼을 한 번 누르면 홈 화면이나 바탕화면에 추가됩니다.'), h('button', { class: 'btn pri', onclick: async () => { const ok = await promptInstall(); draw(); if (ok) toast('설치했습니다. 홈 화면이나 앱 목록에서 열 수 있습니다.'); } }, '한 번에 설치')] : installed() ? [h('p', {}, '설치됐습니다.')] : guide() } as Step]),
    { t: '책을 넣으면 알아서 나눕니다', b: () => [h('ol', { class: 'steps' }, ['서재에서 책 추가를 눌러 파일을 고르세요.', '파일 목차나 제목을 찾아 회차로 나눕니다.', '마음에 안 들면 작품 화면의 분편 조정에서 길이를 바꾸거나 합치고 나누세요.'].map(s => h('li', {}, h('span', {}, s)))), h('p', { class: 'sub' }, '스캔한 PDF는 글자 정보가 없어 OCR을 먼저 해야 합니다.')] },
    { t: '화면을 눌러 메뉴를 여세요', b: () => [h('ol', { class: 'steps' }, ['본문을 한 번 누르면 메뉴가 나타나고, 다시 누르면 사라집니다.', '설정에서 글꼴, 글자 크기, 배경을 바꿉니다.', '보라색 주석 번호를 누르면 주석이 뜨고, 오른쪽 위의 {page}는 그림과 표가 있는 원본 쪽을 엽니다.'].map(s => h('li', {}, h('span', {}, rich(s))))), h('p', { class: 'sub' }, '읽던 위치는 자동으로 기억합니다.')] },
    { t: '백업 파일을 챙기세요', b: () => [h('p', {}, '앱을 지우면 서재도 함께 지워집니다.'), h('p', { class: 'sub' }, auto.canFolder() ? '설정에서 백업 폴더를 한 번 고르면 그 안에 자동으로 저장합니다.' : '저장할 때가 되면 알려 드립니다. 저장을 누르면 백업 파일이 만들어집니다.')] },
  ];
  let i = 0; const box = h('div', { class: 'tour' }), chk = h('input', { type: 'checkbox', checked: flag('notour'), onchange: (e: any) => flag('notour', e.target.checked) });
  const draw = () => { const last = i === steps.length - 1; box.replaceChildren(h('div', { class: 'tour-b', 'aria-live': 'polite' }, h('p', { class: 'ep' }, `${i + 1} / ${steps.length}`), h('h3', {}, steps[i].t), ...steps[i].b().filter(Boolean) as Node[]),
    h('div', { class: 'row2' }, i > 0 && h('button', { class: 'btn', onclick: () => { i--; draw(); } }, '이전'), h('button', { class: 'btn pri', onclick: () => { if (last) s.close(); else { i++; draw(); } } }, last ? '시작하기' : '다음'))); };
  draw(); const s = sheet('사용법', box, first && h('label', { class: 'stp' }, h('span', { class: 'grow' }, '다시 보지 않기'), chk));
}

/* ---------- 자동 백업 ---------- */
let autoT = 0;
function autoSoon() { clearTimeout(autoT); autoT = window.setTimeout(async () => {
  if (busy) return; await auto.run(); if (document.querySelector('.toast,.dim,.orig') || document.body.className) return; // 읽는 중에는 알리지 않는다
  const n = await auto.notice(), later = () => { auto.patch({ snooze: Date.now() + 864e5 }); };
  if (n === 'save') toast('백업 파일을 저장할 때가 됐습니다.', ['저장', () => { auto.saveOut().then(ok => ok && toast('백업을 저장했습니다.')).catch(e => toast(e.message)); }], later);
  if (n === 'permission') toast('자동 백업 폴더 권한이 필요합니다.', ['허용', async () => { if (await auto.folderOk(undefined, true)) { await auto.run(true); toast('자동 백업을 다시 시작했습니다.'); } }], later);
}, 1200); }
async function autoCard() {
  const s = await auto.state(), sn = (await snaps()).reverse(), o = auto.os(), d = await auto.folder(), ok = d && await auto.folderOk(d), per = await navigator.storage?.persisted?.().catch(() => false), when = (t: number) => t ? new Date(t).toLocaleString('ko-KR', { month: 'numeric', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : '아직 없음';
  const tip = { ios: '', windows: '문서 폴더 안에 새 폴더를 만들어 고르세요. OneDrive 폴더를 고르면 클라우드에도 올라갑니다.', mac: '문서 폴더 안에 새 폴더를 만들어 고르세요. iCloud Drive 폴더를 고르면 iPhone 파일 앱에서도 보입니다.', linux: '홈 폴더 안에 새 폴더를 만들어 고르세요.', android: '내장 저장공간의 Documents 안에 새 폴더를 만들어 고르세요.' }[o];
  const act = (f: () => Promise<unknown>, msg?: string) => async () => { try { const r = await f(); if (r === false) return; await route(); if (msg) toast(msg); } catch (e: any) { if (e.name !== 'AbortError') toast(e.message); } };
  return h('section', { class: 'card' }, h('h2', {}, '자동 백업'), h('label', { class: 'stp' }, h('span', { class: 'grow' }, '자동 백업 사용'), h('input', { type: 'checkbox', checked: s.on, onchange: async (e: any) => { await auto.patch({ on: e.target.checked }); route(); } })),
    s.err && h('p', { class: 'err' }, s.err),
    s.on && [h('p', { class: 'sub' }, `앱 안 복사본: ${when(s.snapAt)} (최근 ${sn.length}개 보관)`), h('p', { class: 'sub' }, '실수로 지우거나 잘못 나눈 책을 되돌릴 수 있습니다. 앱을 삭제하면 복사본도 사라지므로 아래의 파일 저장도 함께 쓰세요.'),
      auto.canFolder() ? [h('p', {}, d ? `백업 폴더: ${d.name}` : '백업 폴더가 없습니다'), h('p', { class: 'sub' }, d ? (ok ? `마지막 저장: ${when(s.outAt)} · 최근 7개 보관` : '브라우저가 폴더 접근을 막고 있습니다. 다시 허용해 주세요.') : `폴더를 한 번 고르면 그 안에 자동으로 저장합니다. ${tip}`),
        d && !ok ? h('button', { class: 'btn pri', onclick: act(async () => { if (!await auto.folderOk(d, true)) return false; await auto.run(true); }, '자동 백업을 다시 시작했습니다.') }, '폴더 접근 허용') : h('button', { class: d ? 'btn' : 'btn pri', onclick: act(auto.pickFolder, '이 폴더에 자동으로 저장합니다.') }, d ? '폴더 바꾸기' : '백업 폴더 고르기'), d && h('button', { class: 'btn', onclick: act(auto.dropFolder, '폴더 연결을 해제했습니다. 저장된 파일은 그대로 있습니다.') }, '폴더 연결 해제')]
        : [h('p', {}, o === 'ios' ? '파일 앱에 저장' : '파일로 저장'), h('p', { class: 'sub' }, `마지막 저장: ${when(s.outAt)}. ${o === 'ios' ? 'iOS는 웹앱이 파일 앱에 스스로 저장하는 것을 허용하지 않습니다.' : '이 브라우저는 폴더 자동 저장을 지원하지 않습니다. Chrome이나 Edge에서는 됩니다.'} 바뀐 내용이 있으면 7일마다 알려 드리고, 저장을 누르면 바로 저장합니다.`), h('button', { class: 'btn pri', disabled: !sn.length, onclick: act(auto.saveOut, '백업을 저장했습니다.') }, o === 'ios' ? '지금 파일 앱에 저장' : '지금 파일로 저장')],
      sn.length > 0 && h('button', { class: 'btn', onclick: () => { const w = sheet('복사본에서 되돌리기', h('p', { class: 'sub' }, '고른 시점의 책 구성과 읽은 위치로 바뀝니다. 그 뒤에 추가한 책은 그대로 있습니다. 삭제한 PDF는 본문만 돌아옵니다.'), ...sn.map(x => h('button', { class: 'btn', onclick: async () => { w.close(); if (!await ask('되돌리기', `${when(x.at)} 복사본으로 되돌립니다.`, '되돌리기')) return; try { toast(`${await importAll(new File([x.buf], 'b.zip'))}권을 되돌렸습니다.`); } catch (e: any) { toast(e.message); } } }, `${when(x.at)} · ${x.ids.length}권`))); } }, '복사본에서 되돌리기')],
    !per && navigator.storage?.persist ? h('button', { class: 'btn', onclick: async () => { const y = await navigator.storage.persist(); await route(); toast(y ? '기기 저장소 보호가 켜졌습니다.' : '브라우저가 아직 허용하지 않았습니다. 앱으로 설치해 쓰면 허용되는 경우가 많습니다.'); } }, '기기 저장소 보호 요청') : null);
}

fitViewport(); addEventListener('hashchange', route); history.scrollRestoration = 'manual'; route();
addEventListener('dragover', e => e.preventDefault()); addEventListener('drop', e => { e.preventDefault(); const f = [...e.dataTransfer?.files || []]; if (f.length) doImport(f); });
if ('serviceWorker' in navigator && import.meta.env.PROD) navigator.serviceWorker.register('./sw.js').then(r => {
  const ask = (w: ServiceWorker) => toast('새 버전이 있습니다.', ['적용', () => { navigator.serviceWorker.addEventListener('controllerchange', () => location.reload(), { once: true }); w.postMessage('skip'); }]);
  if (r.waiting && navigator.serviceWorker.controller) ask(r.waiting);
  r.addEventListener('updatefound', () => { const w = r.installing; w?.addEventListener('statechange', () => { if (w.state === 'installed' && navigator.serviceWorker.controller) ask(w); }); });
}).catch(() => {});
