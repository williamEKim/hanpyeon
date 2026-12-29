export type BlockType = 'p' | 'h' | 'note' | 'toc' | 'break' | 'img' | 'code' | 'quote';
/** 책 본문의 최소 단위. 배열 순서가 곧 id이므로 id는 따로 저장하지 않는다. */
export interface Block { t: BlockType; s: string; pg?: number; lv?: number; z?: number; r?: Ref[]; c?: [number, number][]; k?: 'fig' | 'tbl'; box?: [number, number, number, number]; ar?: number; src?: string; sc?: number }
/* 그림 블록(img): PDF는 쪽(pg)과 그 안의 영역(box, 0~1), EPUB·DOCX는 파일 안 경로(src). ar = 가로/세로 비 */
/* sc = 이 블록 앞에서 장면이 바뀐다는 단서의 세기. 3 장식 그림, 2 큰 빈칸, 1 일찍 끝난 쪽 */
/* 코드 블록(code): s에 줄바꿈과 들여쓰기를 그대로 담는다. c = 문장 속 코드의 [시작, 끝) */
/** 주석 번호. a = s 안의 위치, l = 표시할 글자, n~m = 주석 내용 블록 [n, m). n이 없으면 연결되지 않은 위첨자. k·pg는 분석 중에만 쓴다 */
export interface Ref { a: number; l: string; n?: number; m?: number; k?: string; pg?: number }
/** 본문 추출 방식의 버전. 올리면 기존 책에 '다시 분석'을 권한다 */
export const ANALYZER = 6;
export interface Mark { b: number; title: string; lv: number }
export interface Doc {
  title: string; author: string; blocks: Block[];
  outline: Mark[];           // 파일에 들어 있던 목차 (책갈피)
  pages: number; warnings: string[]; cover?: string;
}
export type Method = 'auto' | 'outline' | 'headings' | 'length' | 'llm' | 'manual';
export interface Plan {
  method: Method; used: Exclude<Method, 'auto'>;
  target: number; depth: number; // depth 0 = 자동
  episodes: Episode[];
  rev?: number; // 나누는 규칙의 버전 (2 = 장면 우선)
}
export interface Episode { title: string; start: number; end: number; chars: number } // [start, end)
