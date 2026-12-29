import test from 'node:test'; import assert from 'node:assert/strict';
import { HUES, LEVELS, PAPER, ink, pick } from '../src/core/ink.ts';
const lum = (h: string) => { const [r, g, b] = [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255).map(x => x <= .03928 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4); return .2126 * r + .7152 * g + .0722 * b; };
const ratio = (a: string, b: string) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + .05) / (y + .05); };
test('기본값은 원래 글자색 그대로다', () => { for (const [k, p] of Object.entries(PAPER)) assert.equal(ink(k, ...pick(undefined)), p.ink); });
test('모든 조합이 읽을 만하고 단계마다 또렷해진다', () => { for (const [k, p] of Object.entries(PAPER)) for (let h = 0; h < HUES; h++) { let last = 0; for (let l = 1; l <= LEVELS; l++) { const c = ratio(ink(k, h, l), p.bg); assert.ok(c >= 4.5 && c > last, `${k} ${h} ${l} ${c.toFixed(2)}`); last = c; } } });
test('잘못 저장된 값은 기본값으로', () => { for (const v of [null, 'x', [9, 9], [-1, 0], [1.5, NaN], {}]) assert.deepEqual(pick(v), [0, 3]); assert.deepEqual(pick([2, 5]), [2, 5]); });
