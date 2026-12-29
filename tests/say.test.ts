import test from 'node:test'; import assert from 'node:assert/strict';
import { bundle, korean, LONG, sentences, spoken, usable } from '../src/core/say.ts';
const cut = (s: string) => sentences(s).map(([a, z]) => s.slice(a, z));
test('문장으로 나눈다', () => {
  assert.deepEqual(cut('그는 문을 닫았다. “누구세요?” 그녀가 물었다. 값은 3.14였다…'), ['그는 문을 닫았다.', '“누구세요?”', '그녀가 물었다.', '값은 3.14였다…']);
  assert.deepEqual(cut('“가자!” 그가 말했다.'), ['“가자!”', '그가 말했다.']); assert.deepEqual(cut('Mr. Kim met J. R. Smith. They left.'), ['Mr. Kim met J. R. Smith.', 'They left.']);
  assert.deepEqual(cut('* * *'), []); assert.deepEqual(cut(''), []); assert.deepEqual(cut('제목'), ['제목']);
});
test('긴 문장은 나누되 글자를 빠뜨리지 않는다', () => { for (const s of ['가나다라 마바사, '.repeat(60), '가'.repeat(500), 'word '.repeat(150)]) { const l = cut(s); assert.ok(l.every(x => x.length <= LONG)); assert.equal(l.join('').replace(/\s/g, ''), s.replace(/\s/g, '')); } });
test('읽기 이상한 기호를 정리한다', () => assert.equal(spoken('“그래…” — 그가 *말했다* https://a.b/c'), '그래. , 그가 말했다'));
test('기기 안의 음성만, 책 언어에 맞게', () => { const v = (name: string, lang: string, localService = true) => ({ name, lang, localService, voiceURI: name }); assert.deepEqual(usable([v('Eddy (한국어)', 'ko-KR'), v('Yuna', 'ko-KR'), v('Google 한국의', 'ko-KR', false), v('Samantha', 'en-US'), v('Samsung', 'ko_KR'), v('Yuna', 'ko-KR')], 'ko').map(x => x.name), ['Samsung', 'Yuna', 'Eddy (한국어)']); });
test('짧은 문장은 묶고, 어느 문장인지 위치로 찾는다', () => { const s = '그는 갔다. 그녀는 남았다. 비가 왔다.', l = sentences(s), b = bundle(s, l, 0); assert.equal(b.text, s); assert.deepEqual(b.ends, [6, 15, 22]); assert.equal(bundle(s, l, 1).text, '그녀는 남았다. 비가 왔다.'); const t = '가나다라마바사. '.repeat(60), m = sentences(t); assert.ok(bundle(t, m, 0).text.length <= 200); assert.equal(bundle(t, m, 59).ends.length, 1); });
test('한자 병기와 세는 숫자를 다듬는다', () => {
  assert.equal(korean('천지 만물과 고금(古今)의 일'), '천지 만물과 고금의 일'); assert.equal(korean('古今(고금)의 일 (주석 있음) (진(秦)나라)'), '고금의 일 (주석 있음) (진나라)');
  assert.equal(korean('사과 3개, 20명, 21살, 책 5권, 3시간, 2시 30분, 15시, 24시간'), '사과 세 개, 스무 명, 스물한 살, 책 다섯 권, 세 시간, 두 시 30분, 15시, 24시간');
  for (const s of ['3층', '3개월', '1,234개', '3.5개', '010-1234-56명', '100명', '3천명', '1999년', '05시', '16월']) assert.equal(korean(s), s); assert.equal(korean('6월과 10월, 12월'), '유월과 시월, 12월');
  const s = '사과 3개(三個)다. 비가 왔다.', b = bundle(s, sentences(s), 0, 'ko'); assert.equal(b.text, '사과 세 개다. 비가 왔다.'); assert.equal(b.ends[0], 8);
});
