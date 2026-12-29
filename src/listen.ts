// 듣기(시험 기능). 기기에 들어 있는 음성으로 한 문장씩 읽는다. 단어 신호와 일시정지는 기기마다 동작이 달라 쓰지 않는다
import { bundle, PITCH, sentences, usable, type Span } from './core/say.ts';
export const canListen = 'speechSynthesis' in window && 'SpeechSynthesisUtterance' in window;
export const voices = (lang: string) => canListen ? usable(speechSynthesis.getVoices(), lang) : [];
/** 기기에 맞는 음성이 없고 인터넷 음성만 있는 경우 */
const onlineOnly = (lang: string) => { const all = speechSynthesis.getVoices(); return all.length > 0 && !usable(all, lang).length; };
if (canListen) speechSynthesis.getVoices(); // 목록을 늦게 주는 브라우저가 있어 미리 한 번 부른다
export interface Part { el: HTMLElement; s: string; head?: boolean }
export interface Tone { rate: number; pitch: number; rest: number; voice: string }
interface Host { lang: string; part: (k: number) => Part | null | undefined; tone: () => Tone; next: (k: number) => boolean; show: (el: HTMLElement, r: Range | null) => void; change: () => void; fail: (why: 'voice' | 'start') => void; finish: () => void }
/** 본문 요소 안에서 글자 위치 [a, z)에 해당하는 범위. 주석 번호는 원문 글자가 아니라서 건너뛴다 */
export function rangeIn(el: HTMLElement, [a, z]: Span): Range | null {
  const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT, n => (n.parentElement!.closest('.fn') ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT)), r = document.createRange(); let q = 0, on = false;
  for (let n = w.nextNode() as Text | null; n; n = w.nextNode() as Text | null) { const e = q + n.data.length; if (!on && a < e) { r.setStart(n, a - q); on = true; } if (on && z <= e) { r.setEnd(n, z - q); return r; } q = e; }
  return null;
}
/** 누른 자리의 글자 위치 */
export function offsetIn(el: HTMLElement, x: number, y: number): number {
  const d = document as any, p = d.caretPositionFromPoint?.(x, y), c = p ? { n: p.offsetNode as Node, o: p.offset as number } : (r => r && { n: r.startContainer as Node, o: r.startOffset as number })(d.caretRangeFromPoint?.(x, y)); if (!c || !el.contains(c.n)) return 0;
  const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT, n => (n.parentElement!.closest('.fn') ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT)); let q = 0;
  for (let n = w.nextNode() as Text | null; n; n = w.nextNode() as Text | null) { if (n === c.n) return q + c.o; q += n.data.length; } return 0;
}
export function listener(o: Host) {
  const syn = speechSynthesis, cache = new Map<number, Span[]>(), spans = (k: number) => { let l = cache.get(k); if (!l) cache.set(k, l = sentences(o.part(k)?.s || '')); return l; };
  let k = 0, j = 0, on = false, id = 0, dog = 0, gap = 0, lock: any = null, keepRef: SpeechSynthesisUtterance | null = null, pace = o.lang === 'ko' ? 7 : 15; // pace = 1배속에서 1초에 읽는 글자 수. 읽으면서 기기에 맞춰 고친다
  const wake = async (want: boolean) => { try { if (want && !lock) { lock = await (navigator as any).wakeLock?.request('screen'); lock?.addEventListener('release', () => { lock = null; }); if (!on) wake(false); } else if (!want && lock) { const l = lock; lock = null; await l.release(); } } catch { /* 지원하지 않으면 화면이 꺼질 수 있다 */ } };
  const hush = () => { id++; clearInterval(dog); clearTimeout(gap); if (syn.speaking || syn.pending) { syn.cancel(); return true; } return false; };
  const stop = () => { const was = on; on = false; hush(); wake(false); if (was) o.change(); };
  /** 읽을 문장이 있는 다음 자리로 옮긴다. 화면에 붙은 본문이 끝나면 false */
  const settle = (d: 1 | -1): boolean => { for (;;) { const p = o.part(k); if (p === undefined) return false; if (p && spans(k).length) { if (j < 0) j = spans(k).length - 1; if (j < spans(k).length) return true; } k += d; j = d > 0 ? 0 : -1; if (k < 0) { k = 0; j = 0; return settle(1); } } };
  const mark = () => { const p = o.part(k); if (p && spans(k)[j]) o.show(p.el, rangeIn(p.el, spans(k)[j])); };
  const say = () => {
    if (!on) return; const me = ++id, p = o.part(k)!, t = o.tone(), j0 = j, { text, ends } = bundle(p.s, spans(k), j, o.lang); mark(); o.change();
    let heard = 0, told = false;
    const done = () => { if (me !== id) return; clearInterval(dog); const k0 = k, head = p.head; if (heard && !told && text.length > 20) pace = Math.min(40, Math.max(2, pace * 0.5 + text.length / ((performance.now() - heard) / 1000) / t.rate * 0.5)); j = j0 + ends.length; if (!settle(1)) { on = false; wake(false); o.finish(); return; } if (k !== k0 && !o.next(k)) { stop(); mark(); return; } gap = window.setTimeout(say, k === k0 ? 0 : head ? t.rest + 250 : t.rest); };
    if (!text) { gap = window.setTimeout(done, 0); return; }
    const u = new SpeechSynthesisUtterance(text), l = usable(syn.getVoices(), o.lang), v = l.find(x => x.voiceURI === t.voice) || l[0]; if (v) u.voice = v; u.lang = v?.lang || (o.lang === 'ko' ? 'ko-KR' : 'en-US'); u.rate = t.rate; u.pitch = PITCH[t.pitch - 1] ?? 1;
    let began = false, idle = 0, waited = 0; u.onstart = () => { began = true; heard ||= performance.now(); };
    // 지금 읽는 문장 표시. 위치 신호를 주는 음성은 그대로 따르고, 아니면 읽는 속도로 짐작한다
    const reach = (n: number) => { if (me !== id || !on) return; const i = ends.findIndex(e => n < e), q = j0 + (i < 0 ? ends.length - 1 : i); if (q > j) { j = q; mark(); } };
    u.onboundary = e => { told = true; reach(e.charIndex); }; u.onend = done; u.onerror = e => { if (me === id && e.error !== 'interrupted' && e.error !== 'canceled') { stop(); o.fail('start'); } };
    keepRef = u; syn.speak(u); // 참조를 놓으면 끝 신호가 사라지는 브라우저가 있다
    // 끝 신호가 오지 않는 기기를 위한 확인. 시작조차 안 되면 책을 건너뛰지 않고 멈춘다
    dog = window.setInterval(() => { if (me !== id) return clearInterval(dog); if (syn.speaking) { began = true; heard ||= performance.now(); if (!told) reach((performance.now() - heard) / 1000 * pace * t.rate); } if (syn.speaking || syn.pending) { idle = 0; if (!began && ++waited > 24) { stop(); o.fail('start'); } return; } if (++idle < 5) return; if (began) done(); else if (idle > 16) { stop(); o.fail('start'); } }, 200);
  };
  const from = (k1: number, j1: number, play = on) => { k = k1; j = j1; const cut = hush(); if (!settle(1)) { stop(); return; } mark(); if (!play) { o.change(); return; } if (onlineOnly(o.lang)) { stop(); o.fail('voice'); return; } if (!on) { on = true; wake(true); } if (cut) gap = window.setTimeout(say, 90); else say(); }; // 끊은 직후에는 iOS가 신호를 빠뜨려 잠시 쉰다. 처음에는 누른 순간 바로 말해야 한다
  return {
    get on() { return on; }, get at() { return k; },
    play: () => from(k, j, true), pause: stop, from,
    step: (d: 1 | -1) => { hush(); if (d > 0) j++; else if (--j < 0) { k--; j = -1; } if (!settle(d)) { k = Math.max(0, k - 1); j = -1; settle(-1); } from(k, j); },
    again: () => { if (on) from(k, j); }, /** 글자 위치로 문장 찾기 */ index: (k1: number, off: number) => Math.max(0, spans(k1).findLastIndex(([a]) => a <= off)), spans,
    end: () => { on = false; hush(); wake(false); keepRef = null; void keepRef; },
  };
}
