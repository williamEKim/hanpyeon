// 줄 끝에서 잘린 한국어 단어를 붙일지 띄울지 판단한다.
// 그 책의 줄 안쪽 글에서 "두 글자 사이에 띄어쓰기가 있었는가"를 앞뒤 문맥별로 세어 두고, 같은 문맥의 줄 끝에 적용한다.
const HAN = /[\uac00-\ud7a3]/;
const jong = (c: string) => HAN.test(c) ? (c.charCodeAt(0) - 0xac00) % 28 : -1;
// 단어가 끝날 수 없는 받침: ㄵ ㄶ ㄾ ㄿ ㅀ ㅆ
const OPEN = new Set([5, 6, 13, 14, 15, 20]);
// 단어가 시작될 수 없는 글자
const TAIL = /^[었았였겠를]|^(습니|니다|입니다|에서|에게|으로|이었|이라|이다|이며|에는|에도|까지|부터|처럼|라고|라는|다고|다는|지만)/;
export interface Joiner { p(a: string, b: string): number; f(a: string, b: string): number[] }
// 별도의 한국어 글로 맞춘 가중치 (문맥별 로그 승산과 단어 빈도)
const WEIGHTS: number[] = [0.127, -0.012, -0.013, -0.171, -1.088, 0.925, 0.610, 0.076, 0.532, 0.869, 0.808, -0.125, 0.111, -0.038, 0.200, 1.028, 0.392, 1.652, -2.456];
export function learn(texts: string[]): Joiner {
  const J = new Map<string, number>(), S = new Map<string, number>(), W = new Map<string, number>(); const add = (m: Map<string, number>, k: string) => m.set(k, (m.get(k) || 0) + 1);
  let nj = 0, ns = 0; const word = (w: string) => w.replace(/[^\p{L}\p{N}]/gu, '');
  const keys = (L: string, R: string) => { const l1 = L.slice(-1), l2 = L.slice(-2), r1 = R[0], r2 = R.slice(0, 2); return [`${l1}|`, `|${r1}`, `${l2}|`, `|${r2}`, `${l1}|${r1}`, `${l2}|${r1}`, `${l1}|${r2}`, `${l2}|${r2}`, `${L}|`, `|${R}`]; };
  for (const t of texts) {
    const inner = t.split(' '); if (inner.length > 2) for (const w of inner.slice(1, -1)) add(W, word(w));
    for (let i = 1; i < t.length; i++) {
      const sp = t[i] === ' ', b = sp ? i + 1 : i; if (t[i - 1] === ' ' || b >= t.length || !HAN.test(t[i - 1]) || !HAN.test(t[b])) continue;
      const m = sp ? S : J; sp ? ns++ : nj++; for (const k of new Set(keys(t.slice(Math.max(0, i - 3), i), t.slice(b, b + 3)))) add(m, k);
    }
  }
  const prior = (nj + 1) / (nj + ns + 2), odds = (p: number) => Math.log(p / (1 - p)), rate = (k: string, base: number) => { const j = J.get(k) || 0, s = S.get(k) || 0; return Math.min(0.998, Math.max(0.002, (j + 2 * base) / (j + s + 2))); };
  const f = (a: string, b: string): number[] => {
    const k = keys(a.slice(-3), b.slice(0, 3)), r = k.map(x => rate(x, prior)), mid = rate(k[4], (r[0] + r[1]) / 2);
    r[4] = mid; for (const i of [5, 6, 7]) r[i] = rate(k[i], mid); r[8] = rate(k[8], r[2]); r[9] = rate(k[9], r[3]);
    const A = word(a.split(' ').at(-1)!), B = word(b.split(' ')[0]), w = W.get(A + B) || 0, wa = W.get(A) || 0, wb = W.get(B) || 0;
    return [...r.map(odds), Math.log1p(w), Math.log1p(wa), Math.log1p(wb), +!wa, +!wb, +(A.length === 1), +(B.length === 1), +TAIL.test(b), 1];
  };
  return { f, p(a, b) {
    if (!HAN.test(a.at(-1) || '') || !HAN.test(b[0] || '')) return 0.5;
    if (OPEN.has(jong(a.at(-1)!))) return 0.999;
    return 1 / (1 + Math.exp(-f(a, b).reduce((s, x, i) => s + x * WEIGHTS[i], 0)));
  } };
}
