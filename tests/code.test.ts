import test from 'node:test'; import assert from 'node:assert/strict'; import { load } from './load.ts'; import { cleanBlocks } from '../src/core/validate.ts';
const F = (n: string) => new URL('./fixtures/' + n, import.meta.url).pathname;
test('코드의 줄과 들여쓰기를 살리고 줄 번호를 뗀다', async () => {
  const { blocks: b } = await load(F('code.pdf')), code = b.filter(x => x.t === 'code').map(x => x.s);
  assert.ok(code.includes('void unix_error(char *msg) /* Unix-style error */\n{\n    fprintf(stderr, "%s: %s\\n", msg, strerror(errno));\n\n    exit(0);\n}'), code[0]);
  assert.ok(code.includes('if ((pid = fork()) < 0)\n    unix_error("fork error");'));
  assert.ok(code.some(s => s.startsWith('def walk(node, depth=0):\n    # visit every child\n    for child in node.children:\n        print(')));
  assert.ok(code.some(s => /cal nov 2023\n {4}November 2023\nSu Mo Tu We Th Fr Sa\n {10}1 {2}2 {2}3 {2}4\n 5 {2}6/.test(s)), code[2]);
  assert.equal(code.length, 8); assert.ok(!code.some(s => /example.com\/documentation/.test(s)), '주소만 있는 줄은 코드가 아니다');
  const p = b.find(x => x.s.startsWith('The strerror function'))!; assert.ok(/value of errno\. We can .* following error-reporting function:$/.test(p.s), p.s);
  assert.deepEqual(p.c!.map(([a, z]) => p.s.slice(a, z)), ['strerror', 'errno']);
  assert.ok(!b.some(x => /intentionally left blank/.test(x.s)));
  assert.deepEqual(cleanBlocks(JSON.parse(JSON.stringify(b))), JSON.parse(JSON.stringify(b)));
});
test('코드가 없는 책에는 코드 블록이 생기지 않는다', async () => { for (const f of ['cid.pdf', 'notes_plain.pdf', 'syn_twocol.pdf', 'syn_indent_char.pdf']) assert.ok(!(await load(F(f))).blocks.some(x => x.t === 'code' || x.c), f); });
test('코드가 몇 줄뿐인 책은 코드 책으로 보지 않는다', async () => {
  const { findCode } = await import('../src/core/code.ts'); const mono = new Map([['m', 0.6]]);
  const make = (texts: string[]) => texts.flatMap((s, i) => [{ s: '그가 화면을 보았다.', f: 'b', y: 100 + i * 100 }, { s, f: 'm', y: 140 + i * 100 }]).map(x => ({ s: x.s, x: 50, r: 50 + x.s.length * 6, y: x.y, z: 10, pg: 0, col: 0, rs: [{ s: x.s, x: 50, y: x.y, w: x.s.length * 6, z: 10, f: x.f }] }));
  const run = (t: string[]) => new Set(findCode(make(t), { mono, frames: [], body: 10, lead: 18, skip: () => false, left: () => 50, right: () => 400 }).values()).size;
  assert.equal(run(['WAKE UP, NEO', 'Follow the white rabbit', 'Knock, knock', 'Dear John, I am leaving']), 0);
  assert.equal(run(['$ ls /bin', 'int x = 0;', 'return x;', 'if (a == b) {']), 4);
});
