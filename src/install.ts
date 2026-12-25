// 앱 설치: Chromium 계열은 버튼 한 번으로 설치 창을 띄우고, 나머지는 브라우저에 맞는 순서를 안내한다
let ev: any = null; const subs = new Set<() => void>();
addEventListener('beforeinstallprompt', e => { e.preventDefault(); ev = e; subs.forEach(f => f()); });
addEventListener('appinstalled', () => { ev = null; subs.forEach(f => f()); });
export const onInstallChange = (f: () => void) => { subs.add(f); };
export const installed = () => matchMedia('(display-mode: standalone)').matches || (navigator as any).standalone === true;
export type Way = 'prompt' | 'inapp' | 'ios-safari' | 'ios-other' | 'mac-safari' | 'android' | 'firefox' | 'desktop';
export function way(): Way {
  if (ev) return 'prompt'; const u = navigator.userAgent, ios = /iPhone|iPad|iPod/.test(u) || (/Macintosh/.test(u) && navigator.maxTouchPoints > 1);
  if (/KAKAOTALK|NAVER\(inapp|Instagram|FBAN|FBAV|Line\/|; wv\)/i.test(u)) return 'inapp';
  if (ios) return /CriOS|FxiOS|EdgiOS|OPiOS|GSA\//.test(u) ? 'ios-other' : 'ios-safari';
  if (/Android/.test(u)) return 'android'; if (/Firefox/.test(u)) return 'firefox';
  return /Macintosh/.test(u) && /Safari/.test(u) && !/Chrom/.test(u) ? 'mac-safari' : 'desktop';
}
/** 설치 창을 띄운다. 창은 한 번만 쓸 수 있으므로 닫으면 브라우저가 다시 줄 때까지 안내로 바뀐다 */
export async function promptInstall(): Promise<boolean> { const e = ev; if (!e) return false; ev = null; await e.prompt(); const ok = (await e.userChoice).outcome === 'accepted'; subs.forEach(f => f()); return ok; }
/** 브라우저와 설치한 앱의 서재가 따로인 환경 */
export const splitStorage = () => /^(ios|mac)/.test(way());
