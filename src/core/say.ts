// 소리 내어 읽을 단위(문장)로 나눈다. 위치는 원래 글자 위치 그대로라서 화면 표시와 맞는다
export type Span = [number, number];
const END = /[.!?。！？…]+[”’"'」』》)\]]*(?=\s|$)|[。！？][”’」』]*|[”」』](?=\s)/g, ABBR = /(?:^|\s)(?:Mr|Mrs|Ms|Dr|St|Prof|Sr|Jr|vs|etc|No|[A-Z])\.$/;
export const LONG = 180; // 한 번에 너무 길게 맡기면 중간에 끊기는 음성 엔진이 있다
export function sentences(s: string): Span[] {
  const out: Span[] = []; let a = 0;
  const put = (z: number) => {
    let q = a; a = z; while (q < z && /\s/.test(s[q])) q++; while (z > q && /\s/.test(s[z - 1])) z--;
    while (z - q > LONG) { const w = s.slice(q, q + LONG), c = Math.max(w.lastIndexOf(', '), w.lastIndexOf('; '), w.lastIndexOf(': ')), k = c > LONG / 3 ? c + 1 : w.lastIndexOf(' ') > LONG / 3 ? w.lastIndexOf(' ') : LONG; out.push([q, q + k]); q += k; while (/\s/.test(s[q] || '')) q++; }
    if (q >= z) return; if (/[\p{L}\p{N}]/u.test(s.slice(q, z))) out.push([q, z]); else if (out.length && /\S/.test(s.slice(q, z)) && out.at(-1)![1] <= q) out.at(-1)![1] = z;
  };
  for (const m of s.matchAll(END)) { const z = m.index + m[0].length; if (!ABBR.test(s.slice(a, z))) put(z); }
  put(s.length); return out;
}
/** 음성 엔진이 이상하게 읽는 기호를 정리한다 */
export const spoken = (s: string) => s.replace(/https?:\/\/\S+/g, ' ').replace(/[“”"「」『』《》〈〉*_#|~^]/g, ' ').replace(/[—–]+/g, ', ').replace(/(?:…|\.{3,})+/g, '. ').replace(/\s+/g, ' ').trim();
export interface Voice { voiceURI: string; name: string; lang: string; localService: boolean }
const TOY = /^(eddy|flo|grandma|grandpa|reed|rocko|sandy|shelley|albert|bad news|bahh|bells|boing|bubbles|cellos|fred|good news|jester|junior|kathy|organ|ralph|superstar|trinoids|whisper|wobble|zarvox)\b/i;
/** 책 언어에 맞고 기기 안에서 도는 음성만. 책 내용이 밖으로 나가는 음성은 뺀다 */
export const usable = <V extends Voice>(l: V[], lang: string): V[] => { const seen = new Set<string>(); return l.filter(v => v.localService && v.lang.toLowerCase().replace('_', '-').startsWith(lang) && !seen.has(v.voiceURI) && seen.add(v.voiceURI)).sort((a, b) => Number(TOY.test(a.name)) - Number(TOY.test(b.name)) || a.name.localeCompare(b.name)); };
export const PITCH = [0.7, 0.85, 1, 1.15, 1.3];
/** 끊김을 줄이려고 짧은 문장을 이어서 한 번에 읽는다. ends[i] = i번째 문장이 끝나는 글자 위치 */
export function bundle(s: string, l: Span[], from: number, max = 200): { text: string; ends: number[] } { let text = ''; const ends: number[] = []; for (let i = from; i < l.length; i++) { const t = spoken(s.slice(...l[i])); if (i > from && text.length + t.length > max) break; text += (text && t ? ' ' : '') + t; ends.push(text.length); } return { text, ends }; }
