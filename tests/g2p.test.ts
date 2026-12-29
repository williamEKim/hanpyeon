import test from 'node:test'; import assert from 'node:assert/strict'; import { plain, sound, tokens } from '../src/voice/g2p.ts';
const s = (w: string) => sound(w).normalize('NFC');
test('글자를 발음으로 바꾼다', () => { for (const [a, b] of [['말했다', '말핻따'], ['없었다', '업썯따'], ['앉다', '안따'], ['굳이', '구지'], ['국물', '궁물'], ['좋아', '조아'], ['끝에', '끄테'], ['신라', '실라'], ['읽고', '익꼬'], ['할수록', '할쑤록']]) assert.equal(s(a), b, a); });
test('숫자와 기호를 읽을 수 있게 바꾼다', () => { assert.equal(plain('3층에 사과 3개, 21명 (古今) 3.14 10월'), '삼층에 사과 세개, 스물한명 삼점 일사 시월'); assert.equal(plain('“그래…” 12,345원'), '그래… 만이천삼백사십오원'); });
test('모델 번호: 사이마다 0, 말투와 언어 번호', () => { const t = tokens('가.'); assert.deepEqual(t.x, [0, 0, 0, 160, 0, 179, 0, 212, 0, 0, 0]); assert.equal(t.tone.length, t.x.length); assert.deepEqual([t.tone[1], t.tone[2], t.language[3]], [11, 0, 4]); assert.equal(tokens('앙').x[7], 206); });
