// 한국어 글자를 발음으로 바꾼다 (말했다 → 말핻따). 규칙 자료는 g2pkk(Apache 2.0, harmlessman · Kyubyong Park)에서 가져왔다
import rules from './g2p-rules.json' with { type: 'json' };
const W = '(?:[^\\p{L}\\p{N}\\p{M}_]|$)'; // 자바스크립트의 \W는 한글도 포함해서 따로 정한다
const TABLE = (rules.table as [string, string][]).map(([a, b]) => [new RegExp(a.replace('(\\W|$)', `(${W})`), 'gu'), b.replace(/\\1/g, '$1')] as [RegExp, string]);
const IDIOMS = rules.idioms as [string, string][];
const re = (l: [string, string][]) => l.map(([a, b]) => [new RegExp(a, 'g'), b] as [RegExp, string]);
const EARLY = re([['([ᄌᄍᄎ])ᅧ', '$1ᅥ'], ['([ᄀᄁᄂᄃᄄᄅᄆᄇᄈᄉᄊᄌᄍᄎᄏᄐᄑᄒ])ᅴ', '$1ᅵ'], ['(바)ᆲ($|[^ᄋᄒ])'.normalize('NFD'), '$1ᆸ$2'], ['(너)ᆲ([ᄌᄍ]ᅮ|[ᄃᄄ]ᅮ)'.normalize('NFD'), '$1ᆸ$2'],
  ['ᆮᄋ([ᅵᅧ])', 'ᄌ$1'], ['ᇀᄋ([ᅵᅧ])', 'ᄎ$1'], ['ᆴᄋ([ᅵᅧ])', 'ᆯᄎ$1'], ['ᆮᄒ(ᅵ)', 'ᄎ$1'], ...[['걸', '껄'], ['밖에', '빠께'], ['세라', '쎄라'], ['수록', '쑤록'], ['지라도', '찌라도'], ['지언정', '찌언정'], ['진대', '찐대']].map(([a, b]) => ['ᆯ' + a.normalize('NFD'), 'ᆯ' + b.normalize('NFD')] as [string, string])]);
// 원본은 형태소 분석기로 어간을 찾는다. 앉-, 얹-, 젊- 처럼 거의 용언에만 쓰는 받침만 규칙으로 대신한다
const STEM = re([['ᆬᄀ', 'ᆫᄁ'], ['ᆬᄃ', 'ᆫᄄ'], ['ᆬᄉ', 'ᆫᄊ'], ['ᆬᄌ', 'ᆫᄍ'], ['(젊|닮|굶|옮|곪)ᄀ', '$1ᄁ'], ['(젊|닮|굶|옮|곪)ᄃ', '$1ᄄ'], ['(젊|닮|굶|옮|곪)ᄉ', '$1ᄊ'], ['(젊|닮|굶|옮|곪)ᄌ', '$1ᄍ']].map(([a, b]) => [a.normalize('NFD'), b] as [string, string]));
const LINK = [...'ᆨᄀ ᆩᄁ ᆫᄂ ᆮᄃ ᆯᄅ ᆷᄆ ᆸᄇ ᆺᄉ ᆻᄊ ᆽᄌ ᆾᄎ ᆿᄏ ᇀᄐ ᇁᄑ'.split(' ').map(x => [x[0] + 'ᄋ', x[1]]), ...'ᆪᆨᄊ ᆬᆫᄌ ᆰᆯᄀ ᆱᆯᄆ ᆲᆯᄇ ᆳᆯᄊ ᆴᆯᄐ ᆵᆯᄑ ᆹᆸᄊ'.split(' ').map(x => [x[0] + 'ᄋ', x.slice(1)]), ['ᇂᄋ', 'ᄋ'], ['ᆭᄋ', 'ᄂ'], ['ᆶᄋ', 'ᄅ']];
/** 단어 하나의 발음. 모델이 단어마다 따로 바꾼 발음으로 학습돼서, 단어 사이 연음은 넣지 않는다 */
export function sound(word: string, stem = true): string {
  let s = word; for (const [a, b] of IDIOMS) s = s.replaceAll(a, b); s = s.normalize('NFD'); if (stem) for (const [a, b] of STEM) s = s.replace(a, b);
  for (const [a, b] of EARLY) s = s.replace(a, b); for (const [a, b] of TABLE) s = s.replace(a, b); for (const [a, b] of LINK) s = s.replaceAll(a, b);
  return s.replace(/(^|[^\u1100-\u1112])([\u1161-\u1175])/g, '$1ᄋ$2');
}
const D = ' 일이삼사오육칠팔구', M = ' 한 두 세 네 다섯 여섯 일곱 여덟 아홉'.split(' ').slice(1), T = ' 열 스물 서른 마흔 쉰 예순 일흔 여든 아흔'.split(' ').slice(1), COUNT = /^(군데|권|개|그루|닢|두|마리|모금|발짝|방울|벌|살|시(?!간)|움큼|채|척|켤레|톨|통|명|사람|잔|병|송이|가지)/;
M.unshift(''); T.unshift('');
/** 숫자를 읽는다. 세는 말 앞이면 하나, 둘 식으로 (3개 → 세개, 3층 → 삼층) */
export function number(n: string, next = ''): string {
  if (/^월/.test(next) && (n === '6' || n === '10')) return n === '6' ? '유' : '시';
  n = n.replaceAll(',', '').replace(/^0+(?=\d)/, ''); if (n.length > 16) return [...n].map(c => c === '0' ? '영' : D[+c]).join(''); if (n === '0') return '영'; const v = Number(n);
  if (v < 100 && COUNT.test(next) && !(v > 24 && /^시/.test(next))) return v === 20 ? '스무' : T[Math.floor(v / 10)] + M[v % 10];
  let out = ''; const big = ['', '만', '억', '조']; for (let g = Math.ceil(n.length / 4) - 1; g >= 0; g--) { const p = n.slice(Math.max(0, n.length - g * 4 - 4), n.length - g * 4).padStart(4, '0'); let t = ''; [...p].forEach((c, i) => { if (c !== '0') t += (c === '1' && i < 3 ? '' : D[+c]) + ['천', '백', '십', ''][i]; }); if (t) out += (t === '일' && g === 1 ? '' : t) + big[g]; }
  return out;
}
const ABC: Record<string, string> = Object.fromEntries('A에이 B비 C씨 D디 E이 F에프 G지 H에이치 I아이 J제이 K케이 L엘 M엠 N엔 O오 P피 Q큐 R알 S에스 T티 U유 V브이 W더블유 X엑스 Y와이 Z지'.split(' ').map(x => [x[0], x.slice(1)]));
/** 읽을 수 있는 한글과 문장 부호만 남긴다 */
export const plain = (s: string) => s.replace(/[\u3400-\u9fff\uf900-\ufaff]+/g, '').replace(/[[({（〈《「『][\s,.·]*[\])}）〉》」』]/g, '').replace(/(\d[\d,]*)\.(\d+)/g, (_, a, b) => `${number(a)}점 ${[...b as string].map(c => c === '0' ? '영' : D[+c]).join('')}`).replace(/(\d[\d,]*)(\S*)/g, (_, a: string, z: string) => { const tail = a.endsWith(',') ? ',' : ''; return number(a, tail ? '' : z) + tail + z; }).replace(/%/g, '퍼센트').replace(/[A-Za-z]/g, c => ABC[c.toUpperCase()]).replace(/[。]/g, '.').replace(/[，、·;:]/g, ',').replace(/…+|\.{2,}/g, '…').replace(/[^가-힣ㄱ-ㅎㅏ-ㅣ\s.,!?…-]/g, ' ').replace(/\s+([.,!?…])/g, '$1').replace(/\s+/g, ' ').trim();
// 모델의 글자표. MeloTTS 저장소의 symbols.py가 아니라 한국어 모델 config.json의 순서를 따른다 (서로 2칸 어긋난다). 한글 자모 162~208, 문장 부호 210~
const JAMO = 'ᄀᄁᄂᄃᄄᄅᄆᄇᄈᄉᄊᄋᄌᄍᄎᄏᄐᄑ하ᅢᅣᅤᅥᅦᅧᅨᅩᅪᅫᅬᅭᅮᅯᅰᅱᅲᅳᅴᅵᆨᆫᆮᆯᆷᆸᆼ', ID = new Map([...JAMO].map((c, i) => [c, 162 + i])); [...'!?…,.'].forEach((c, i) => ID.set(c, 210 + i)); ID.set('-', 216);
/** 모델에 넣을 번호. 학습 때처럼 소리마다 사이에 0을 끼운다 */
export function tokens(text: string): { x: number[]; tone: number[]; language: number[]; read: string } {
  const read = plain(text).split(' ').flatMap(w => w.split(/([.,!?…-])/)).filter(Boolean).map(w => /^[.,!?…-]$/.test(w) ? w : sound(w)), ids = [0, ...read.flatMap(w => [...w].map(c => ID.get(c)).filter(v => v !== undefined) as number[]), 0], x: number[] = [0], tone = [0], language = [0];
  for (const v of ids) { x.push(v, 0); tone.push(11, 0); language.push(4, 0); } return { x, tone, language, read: read.join(' ').normalize('NFC') };
}
