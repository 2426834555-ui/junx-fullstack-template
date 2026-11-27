import { useEffect, useState } from 'react';

/** 与主题 CSS 里的移动端断点保持一致 */
const MOBILE_QUERY = '(max-width: 860px)';

/**
 * 是否移动端。
 * 用 JS 而不是纯 CSS：填报页/公示页在手机上要换一套 DOM（卡片 vs 表格），
 * 单纯改样式做不到「27 列表格变成人物列表」。
 */
export function useIsMobile(): boolean {
  const [mobile, setMobile] = useState<boolean>(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return false;
    return window.matchMedia(MOBILE_QUERY).matches;
  });

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return undefined;
    const mql = window.matchMedia(MOBILE_QUERY);
    const onChange = (e: MediaQueryListEvent) => setMobile(e.matches);
    setMobile(mql.matches);
    mql.addEventListener('change', onChange);
    return () => mql.removeEventListener('change', onChange);
  }, []);

  return mobile;
}

export default useIsMobile;
