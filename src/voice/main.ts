// 음성 모델 시험 페이지. 앱과 따로 두고, 모델은 사용자가 누를 때만 내려받는다
import { sentences } from '../core/say.ts';
import { tokens } from './g2p.ts';
const REPO = 'https://huggingface.co/gnyong/melotts-kr-onnx/resolve/main/', RATE = 44100, BOX = 'voice-model';
const MODELS = [{ f: 'melotts_kr_int8.onnx', n: '작은 모델 (53MB, 앱에 넣을 후보)', size: 53465508, sha: '421b94ce7e803fdd0126c7d39d90192b64878794619668cf3ec12611fc860f88' }, { f: 'melotts_kr_fp32.onnx', n: '원본 크기 (171MB, 음질 비교용)', size: 170506511, sha: 'a2450570c59a18361717842c25a1800cb8a67d150d9b3f1dc05d253c4e2220e9' }];
const SAMPLE = '바람이 멈추자 골목이 조용해졌다. 그는 3층 창가에 서서 한참 동안 불빛을 바라보았다. "이제 돌아가야 해." 그녀가 낮은 목소리로 말했다.\n그는 대답 대신 식은 찻잔을 내려놓았다. 스무 해 전에도 두 사람은 이 창가에 나란히 앉아 있었다. 그때는 비가 왔고, 골목 끝에는 작은 서점이 있었다. 지금은 아무것도 남아 있지 않았다.\n"편지는 읽었어?" 그녀가 물었다. 그는 고개를 끄덕였지만 끝까지 읽었다고는 말하지 않았다.';
const el = <K extends keyof HTMLElementTagNameMap>(t: K, p: object = {}, ...c: (Node | string)[]) => { const e = Object.assign(document.createElement(t), p); e.append(...c); return e; };
const most = globalThis.crossOriginIsolated ? Math.min(4, Math.max(1, (navigator.hardwareConcurrency || 4) - 1)) : 1; let threads = most;
const sel = el('select', { ariaLabel: '모델' }, ...MODELS.map((m, i) => el('option', { value: String(i) }, m.n))), spd = el('select', { ariaLabel: '속도' }, ...[0.8, 0.9, 1, 1.1, 1.25].map(v => el('option', { value: String(v), selected: v === 1 }, `속도 ${v}`))), thr = el('select', { ariaLabel: '스레드' }, ...[4, 3, 2, 1].filter(v => v <= most).map(v => el('option', { value: String(v) }, `CPU ${v}개 사용${v === most ? ' (기본)' : ''}`))), text = el('textarea', { value: SAMPLE, ariaLabel: '읽을 글' });
const load = el('button', { className: 'pri', onclick: () => fetchModel() }, '1. 모델 내려받기'), go = el('button', { className: 'pri', disabled: true, onclick: () => run() }, '2. 읽기 시작'), halt = el('button', { disabled: true, onclick: () => halted() }, '멈춤'), wipe = el('button', { onclick: async () => { await caches.delete(BOX); msg('내려받은 모델을 지웠습니다.'); } }, '모델 지우기'), copy = el('button', { disabled: true, onclick: async () => { try { await navigator.clipboard.writeText(report); msg('결과를 복사했습니다.'); } catch { msg(report); } } }, '결과 복사');
const note = el('p', { className: 'sub', role: 'status' }), fill = el('i'), table = el('table'), verdict = el('p', { className: 'big' }), say = el('p', { id: 'say' }), msg = (s: string) => { note.textContent = s; };
document.getElementById('app')!.append(el('h1', {}, '음성 모델 시험'), el('p', { className: 'sub' }, '한국어 음성 모델(MeloTTS)이 이 기기에서 얼마나 자연스럽고 빠른지 확인합니다. 글은 기기 안에서만 처리합니다. 모델 파일은 huggingface.co에서 받습니다.'), sel, load, el('div', { className: 'bar' }, fill), note, text, el('div', { className: 'row' }, spd, thr), el('div', { className: 'row' }, go, halt), say, el('h2', {}, '결과'), verdict, table, el('div', { className: 'row' }, copy, wipe), el('p', { className: 'sub' }, '와이파이에서 받는 것을 권합니다. CPU 개수를 바꾸면 모델을 다시 엽니다.'), el('p', { className: 'sub' }, '모델: MeloTTS (MyShell.ai, MIT) · 변환: gnyong/melotts-kr-onnx (MIT) · 발음 규칙: g2pkk (Apache 2.0)'), el('p', {}, el('a', { href: './' }, '한편씩으로 돌아가기')));
let tick = 0, w: Worker | null = null, made = 0, gen = 0, report = '', ctx: AudioContext | null = null, name = '', nodes: AudioBufferSourceNode[] = [];
const wait = new Map<number, (d: any) => void>();
const start = (buf: ArrayBuffer) => new Promise<number>((ok, no) => { w?.terminate(); wait.clear(); w = new Worker(new URL('./tts.worker.ts', import.meta.url), { type: 'module' }); w.onerror = e => { const x = e.message || '음성 처리기가 꺼졌습니다. 메모리가 부족할 수 있습니다'; no(new Error(x)); for (const f of wait.values()) f({ error: x }); wait.clear(); }; w.onmessage = ({ data: d }) => { if (d.ready) ok(d.ready); else if (d.id === undefined) no(new Error(d.error)); else { wait.get(d.id)?.(d); wait.delete(d.id); } }; w.postMessage({ load: buf, base: document.baseURI, threads }, [buf]); });
async function fetchModel() {
  const m = MODELS[+sel.value], url = REPO + m.f; name = ''; threads = +thr.value; stop(); load.disabled = true; go.disabled = true; fill.style.width = '0';
  try {
    const box = await caches.open(BOX), had = await box.match(url); let buf: ArrayBuffer;
    if (had) { msg('저장된 모델을 여는 중'); buf = await had.arrayBuffer(); }
    else {
      const r = await fetch(url); if (!r.ok || !r.body) throw new Error(`내려받지 못했습니다 (${r.status})`); const all = new Uint8Array(m.size); let n = 0;
      for (const q = r.body.getReader(); ;) { const { done, value } = await q.read(); if (done) break; if (n + value.length > m.size) throw new Error('파일 크기가 예상과 다릅니다'); all.set(value, n); n += value.length; fill.style.width = n / m.size * 100 + '%'; msg(`내려받는 중 ${Math.round(n / 1e6)} / ${Math.round(m.size / 1e6)}MB`); }
      msg('파일 확인 중'); const h = [...new Uint8Array(await crypto.subtle.digest('SHA-256', all))].map(b => b.toString(16).padStart(2, '0')).join(''); if (n !== m.size || h !== m.sha) throw new Error('파일이 확인된 내용과 달라서 쓰지 않습니다'); buf = all.buffer; await box.put(url, new Response(all)).catch(() => {});
    }
    msg('모델을 준비하는 중 (수십 초 걸릴 수 있습니다)'); made = await start(buf); name = m.n; go.disabled = false; msg(`준비됐습니다. (${(made / 1000).toFixed(1)}초) 읽기 시작을 누르세요.`);
  } catch (e) { msg(`실패: ${(e as Error).message}`); } finally { load.disabled = false; }
}
thr.onchange = () => { if (name) fetchModel(); };
/** 만드는 도중에 멈추면 계산이 계속 남아 다음 시도를 막으므로 처리기를 새로 연다 */
function halted() { const mid = wait.size > 0; stop(); if (mid) { msg('멈추고 모델을 다시 여는 중'); fetchModel(); } else msg('멈췄습니다.'); }
function stop() { gen++; clearInterval(tick); nodes.forEach(n => { try { n.stop(); } catch { /* 이미 끝남 */ } }); nodes = []; halt.disabled = true; if (w && name) go.disabled = false; }
async function run() {
  stop(); const me = ++gen; go.disabled = true; halt.disabled = false; copy.disabled = true; verdict.textContent = ''; table.replaceChildren(); try { (navigator as any).audioSession.type = 'playback'; } catch { /* 없는 브라우저 */ }
  navigator.wakeLock?.request('screen').catch(() => {}); ctx ??= new AudioContext({ sampleRate: RATE }); ctx.resume(); const parts = text.value.split(/\n+/).flatMap((p, k) => sentences(p).map(([a, z], j) => ({ s: p.slice(a, z), first: j === 0 && k > 0 }))), spans = parts.map(p => el('span', {}, p.s)); say.replaceChildren(...spans.flatMap((x, i) => [i && parts[i].first ? el('br') : ' ', x]));
  const t0 = performance.now(); let at = 0, busy = 0, sound = 0, gaps = 0, gapSec = 0, firstMs = 0;
  try {
    for (let i = 0; i < parts.length; i++) {
      const k = tokens(parts[i].s); if (k.x.length < 8) continue; const id = me * 1000 + i, t1 = performance.now(), show = () => msg(`${i + 1} / ${parts.length} 문장 만드는 중 · ${Math.round((performance.now() - t1) / 1000)}초 지남${firstMs ? '' : ' (첫 문장은 오래 걸립니다)'}`); show(); clearInterval(tick); tick = window.setInterval(() => { show(); if (performance.now() - t1 > 120000) wait.get(id)?.({ error: '2분이 지나도 문장을 만들지 못했습니다. CPU 개수를 1개로 바꿔 다시 해보세요' }); }, 500);
      const d = await new Promise<any>(ok => { wait.set(id, ok); w!.postMessage({ id, ...k, speed: +spd.value }); }); clearInterval(tick); if (me !== gen) return; if (d.error) throw new Error(d.error);
      let top = 0; for (const v of d.audio as Float32Array) top = Math.max(top, Math.abs(v)); if (!d.audio.length || !Number.isFinite(top) || top < 1e-3) throw new Error('모델이 소리를 만들지 못했습니다');
      busy += d.ms; const sec = d.audio.length / RATE; sound += sec; verdict.textContent = `지금까지 1초 소리에 ${(busy / 1000 / sound).toFixed(2)}초`; const b = ctx.createBuffer(1, d.audio.length, RATE); b.copyToChannel(d.audio, 0); const n = ctx.createBufferSource(); n.buffer = b; n.connect(ctx.destination); nodes.push(n);
      const now = ctx.currentTime + 0.05, pause = parts[i].first ? 0.45 : 0.2; if (!firstMs) { firstMs = performance.now() - t0; at = now; } else { at += pause; if (at < now) { gaps++; gapSec += now - at; at = now; } } n.start(at); const from = at; at += sec;
      setTimeout(() => { if (me === gen) { spans.forEach(x => x.classList.remove('on')); spans[i].classList.add('on'); } }, Math.max(0, (from - ctx.currentTime) * 1000));
    }
    if (!sound) throw new Error('읽을 한글이 없습니다'); const f = busy / 1000 / sound; verdict.textContent = f < 0.6 ? '빠릅니다. 앱에 넣어도 끊기지 않을 속도입니다.' : f < 0.9 ? '간신히 따라갑니다. 오래 들으면 끊길 수 있습니다.' : '느립니다. 읽는 속도를 만들기가 못 따라갑니다.';
    const rows = [['모델', name], ['1초 소리를 만드는 시간', `${f.toFixed(2)}초`], ['첫 소리까지', `${(firstMs / 1000).toFixed(1)}초`], ['중간에 끊긴 횟수', `${gaps}번 (${gapSec.toFixed(1)}초)`], ['만든 소리 길이', `${sound.toFixed(1)}초`], ['모델 준비', `${(made / 1000).toFixed(1)}초`], ['스레드', String(threads)]]; table.replaceChildren(...rows.map(r => el('tr', {}, ...r.map(c => el('td', {}, c))))); report = rows.map(r => r.join(': ')).join('\n') + '\n' + navigator.userAgent; copy.disabled = false; msg('다 만들었습니다. 끝까지 들어보세요.');
    setTimeout(() => { if (me === gen) { halt.disabled = true; go.disabled = false; spans.forEach(x => x.classList.remove('on')); } }, Math.max(0, (at - ctx.currentTime) * 1000));
  } catch (e) { if (me === gen) { stop(); name = ''; go.disabled = true; w?.terminate(); w = null; wait.clear(); msg(`실패: ${(e as Error).message}. 모델 내려받기를 다시 누르면 저장된 파일로 엽니다.`); } }
}
