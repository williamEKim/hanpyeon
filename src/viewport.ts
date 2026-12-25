// iOS 홈 화면 앱 보정. 상태 표시줄 뒤까지 그리는 방식으로 설치된 앱은
// (1) 상단 흐림 효과가 헤더를 덮고 (2) 화면 높이가 상태 표시줄만큼 짧게 보고된다 (WebKit bug 313800).
// 실제로 모자란 높이를 재서 쓰므로 iOS가 고쳐지면 보정값은 0이 된다.
export function fitViewport() {
  if ((navigator as any).standalone !== true) return;
  const probe = document.createElement('div'); probe.style.cssText = 'position:fixed;top:0;bottom:0;left:0;width:0;visibility:hidden;pointer-events:none;box-sizing:border-box;padding-top:env(safe-area-inset-top)'; document.body.append(probe);
  const fit = () => {
    const st = parseFloat(getComputedStyle(probe).paddingTop) || 0, short = screen.height - probe.getBoundingClientRect().height, on = st > 0 && innerHeight > innerWidth, r = document.documentElement.style;
    r.setProperty('--gap', on && short > 0 && short <= st + 4 ? short + 'px' : '0px'); r.setProperty('--blur', on ? '28px' : '0px');
  };
  fit(); for (const e of ['resize', 'orientationchange', 'pageshow']) addEventListener(e, fit); document.addEventListener('visibilitychange', () => { if (!document.hidden) fit(); });
}
