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
export const STEPS: Record<Exclude<Way, 'prompt'>, string[]> = {
  inapp: ['메신저나 앱 안에서 열린 화면에서는 설치할 수 없습니다. 아래 버튼으로 주소를 복사하세요.', 'iPhone은 Safari, Android는 Chrome을 열어 주소를 붙여넣으세요.', '그 화면에서 다시 설치를 누르세요.'],
  'ios-safari': ['주소창 옆의 {more}를 누르고 {share} 공유를 고르세요. {share}가 바로 보이면 그것을 누르세요.', '목록을 아래로 내려 {add} 홈 화면에 추가를 누르세요. 없으면 더 보기를 먼저 누르세요.', '‘웹 앱으로 열기’를 켜 둔 채 추가를 누르세요.', '홈 화면의 한편씩을 열어 책을 넣으세요.'],
  'ios-other': ['주소창이나 메뉴에 있는 {share} 공유를 누르세요.', '{add} 홈 화면에 추가를 누르세요. 없으면 Safari에서 열어 주세요.', '홈 화면의 한편씩을 열어 책을 넣으세요.'],
  'mac-safari': ['화면 맨 위의 파일 메뉴를 여세요.', 'Dock에 추가를 고르고 추가를 누르세요.', 'Dock의 한편씩을 열어 책을 넣으세요.'],
  android: ['브라우저의 {more} 메뉴를 여세요.', '홈 화면에 추가 또는 앱 설치를 누르세요.'],
  firefox: ['이 브라우저는 앱 설치를 지원하지 않을 수 있습니다.', 'Chrome이나 Edge에서 열면 버튼 한 번으로 설치할 수 있습니다. 책은 브라우저마다 따로 저장됩니다.'],
  desktop: ['주소창 오른쪽의 설치 아이콘을 누르세요.', '없으면 브라우저 메뉴에서 앱 설치 또는 페이지를 앱으로 설치를 고르세요.'],
};
/** 브라우저와 설치한 앱의 서재가 따로인 환경 */
export const splitStorage = () => /^(ios|mac)/.test(way());
