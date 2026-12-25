// iOS 홈 화면 앱은 상단 흐림 효과가 상태 표시줄보다 아래까지 내려와 헤더를 덮는다. 세로 화면에서만 헤더를 그만큼 내린다.
// 화면 하단은 style.css의 html min-height로 처리한다.
export function fitViewport() {
  if ((navigator as any).standalone !== true) return;
  const probe = document.createElement('div'); probe.style.cssText = 'position:fixed;top:0;left:0;width:0;visibility:hidden;pointer-events:none;padding-top:env(safe-area-inset-top)'; document.body.append(probe);
  const fit = () => document.documentElement.style.setProperty('--blur', parseFloat(getComputedStyle(probe).paddingTop) > 0 && innerHeight > innerWidth ? '28px' : '0px');
  fit(); for (const e of ['resize', 'orientationchange', 'pageshow']) addEventListener(e, fit);
}
