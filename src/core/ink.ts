// 본문 글자색. 배경마다 색 4가지와 밝기 5단계를 만든다. [0, 3]이 원래 글자색이다
export interface Paper { bg: string; ink: string; night: boolean }
export const PAPER: Record<string, Paper> = { dark: { bg: '#17171a', ink: '#cfcfd6', night: true }, black: { bg: '#000000', ink: '#b9b9c0', night: true }, sepia: { bg: '#f3ead9', ink: '#43382a', night: false }, light: { bg: '#ffffff', ink: '#222226', night: false } };
const HUE = { night: ['#ffffff', '#fbe6c2', '#cfe0ff', '#d2ecd0'], day: ['#000000', '#3a1f00', '#0c1f3d', '#0f2a12'] };
export const HUES = 4, LEVELS = 5;
const mix = (a: string, b: string, k: number) => '#' + [1, 3, 5].map(i => Math.round(parseInt(a.slice(i, i + 2), 16) * k + parseInt(b.slice(i, i + 2), 16) * (1 - k)).toString(16).padStart(2, '0')).join('');
const whole = (v: unknown, a: number, z: number, d: number) => Number.isInteger(v) && (v as number) >= a && (v as number) <= z ? v as number : d;
/** 저장된 값이 잘못됐으면 원래 색으로 돌린다 */
export const pick = (v: unknown): [number, number] => { const l = Array.isArray(v) ? v : []; return [whole(l[0], 0, HUES - 1, 0), whole(l[1], 1, LEVELS, 3)]; };
export function ink(theme: string, hue: number, level: number): string {
  const p = PAPER[theme] || PAPER.dark, far = HUE[p.night ? 'night' : 'day'][hue], mid = hue ? mix(far, p.bg, p.night ? 0.78 : 0.86) : p.ink;
  return level < 3 ? mix(mid, p.bg, [0.76, 0.88][level - 1]) : mix(far, mid, (level - 3) / 2);
}
