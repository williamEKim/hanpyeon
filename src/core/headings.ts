const N = '[0-9０-９一二三四五六七八九十百]+';
const R: [RegExp, number][] = [
  [new RegExp(`^제?\\s*${N}\\s*(부|권)(?=[\\s.:·\\-–—]|$)`), 1],
  [new RegExp(`^제?\\s*${N}\\s*(장|편|화|막|강|회|章|話)(?=[\\s.:·\\-–—]|$)`), 2],
  [new RegExp(`^제?\\s*${N}\\s*(절|節)(?=[\\s.:·\\-–—]|$)`), 3],
  [/^(part|book)\s+([0-9]+|[ivxlc]+|one|two|three|four|five|six|seven|eight|nine|ten)\b/i, 1],
  [/^(chapter|appendix)\s+([0-9]+|[ivxlca-f]+|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)\b/i, 2],
  [/^(프롤로그|에필로그|서문|서론|서장|종장|결론|머리말|맺음말|들어가며|나가며|시작하며|마치며|여는 글|닫는 글|옮긴이의 말|작가의 말|지은이의 말|후기|부록|외전|해설|감사의 말|참고문헌|찾아보기|prologue|epilogue|introduction|preface|foreword|conclusion|afterword|acknowledge?ments|references|bibliography|index)(?=[\s.:·\-–—0-9]|$)/i, 2],
];
/** 제목 패턴이면 단계(1~3), 아니면 0. 문장으로 끝나면 제목으로 보지 않는다. */
export function headingLevel(s: string): number {
  const t = s.trim();
  if (!t || t.length > 60 || /[다요죠까][.!?…"”’']*$/.test(t) && t.length > 14 || /[,;]$/.test(t)) return 0;
  for (const [r, l] of R) if (r.test(t)) return l;
  return 0;
}
export const TOC_LINE = /(?:[.·…․‥]\s*){3,}\s*\d+\s*$|^\S.{0,60}\s\d{1,4}$/;
export const isTocTitle = (s: string) => /^(목\s*차|차\s*례|contents|table of contents)$/i.test(s.trim());
export const isBreak = (s: string) => /^[\s*＊✽※◇◆○●■□☆★#~·•\-–—=_]{1,20}$/.test(s) && /\S/.test(s) && !/^[-–—·•]$/.test(s.trim());
export const norm = (s: string) => s.normalize('NFKC').replace(/[\s.,:;·…'"“”‘’\-–—()\[\]<>《》〈〉]/g, '').toLowerCase();
