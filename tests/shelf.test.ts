import test from 'node:test'; import assert from 'node:assert/strict';
import { cleanName, flip, folders, freeName, guess, shown, state } from '../src/core/shelf.ts';
const B = (id: string, title: string, folder?: string, opened = 0, done = false) => ({ id, title, folder, opened, done });
const all = [B('a', '듄 10부', '듄', 5), B('b', '듄 2부', '듄', 9, true), B('c', '모비 딕', undefined, 7), B('d', '에마'), B('e', 'Algorithms', '기술서')], ids = (l: { id: string }[]) => l.map(b => b.id).join('');
test('탭마다 보여주는 책', () => {
  const d = (b: any) => b.done; assert.equal(ids(shown(all, '', 0, d)), 'cd'); assert.equal(ids(shown(all, '', 1, d)), 'bca'); assert.equal(ids(shown(all, '', 2, d)), 'b');
  assert.equal(ids(shown(all, '듄', 0, d)), 'ba'); assert.equal(ids(shown(all, '듄', 1, d)), 'ba'); assert.deepEqual(folders(all), ['기술서', '듄']);
});
test('모두 선택 동그라미', () => { const s = new Set<string>(), l = ['a', 'b']; assert.equal(state(l, s), 0); s.add('a'); assert.equal(state(l, s), 1); flip(l, s); assert.equal(state(l, s), 2); flip(l, s); assert.equal(s.size, 0); assert.equal(state([], s), 0); });
test('폴더 이름 제안', () => {
  assert.equal(guess(['듄 1부', '듄 2부']), '듄'); assert.equal(guess(['해리포터 1권', '해리포터 10권']), '해리포터'); assert.equal(guess(['The Expanse Vol. 1', 'The Expanse Vol. 2']), 'The Expanse'); assert.equal(guess(['모비 딕', '에마']), ''); assert.equal(guess(['Learning Linux', 'Learning Lisp']), 'Learning'); assert.equal(guess(['이상한 나라', '이방인']), '');
  assert.equal(cleanName('  a\n b  '), 'a b'); assert.equal(cleanName('가'.repeat(60)).length, 40);
});
test('자동 폴더 이름은 겹치지 않는다', () => { assert.equal(freeName('듄', []), '듄'); assert.equal(freeName('듄', ['듄', '듄 2']), '듄 3'); assert.ok(freeName('가'.repeat(40), ['가'.repeat(40)]).length <= 40); });
