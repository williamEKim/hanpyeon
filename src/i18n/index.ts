// 언어 추가 방법: ko.ts와 같은 모양의 파일을 만들고 아래 LANGS에 등록한다
import { en } from './en.ts';
import { ko, type Messages } from './ko.ts';
const LANGS: Record<string, Messages> = { ko, en };
/** 지금 언어의 문구. 언어를 바꾸면 이 값이 바뀌므로 상수에 미리 담아 두지 않는다 */
export let T: Messages = ko;
const get = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } }, put = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* 저장 불가 */ } };
let mem = '';
export const langChoice = () => get('lang') ?? mem;
const pick = (c: string) => c && LANGS[c] ? c : (navigator.languages || [navigator.language]).map(l => l.slice(0, 2)).find(l => LANGS[l]) || 'en';
const use = (c: string) => { const l = pick(c); T = LANGS[l]; document.documentElement.lang = l; document.title = T.app; };
/** ''이면 기기 언어를 따른다 */
export function setLang(c: string) { mem = c; put('lang', c); use(c); }
/** 언어 선택이 생기기 전부터 쓰던 사람은 한국어를 유지한다 */
export async function initLang(existing: () => Promise<boolean>) { if (get('lang') === null) put('lang', await existing().catch(() => false) ? 'ko' : ''); use(langChoice()); }
