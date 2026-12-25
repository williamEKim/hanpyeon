export type BlockType = 'p' | 'h' | 'note' | 'toc' | 'break';
/** 책 본문의 최소 단위. 배열 순서가 곧 id이므로 id는 따로 저장하지 않는다. */
export interface Block { t: BlockType; s: string; pg?: number; lv?: number; z?: number }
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
}
export interface Episode { title: string; start: number; end: number; chars: number } // [start, end)
