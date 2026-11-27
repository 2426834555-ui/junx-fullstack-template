/**
 * 主题控制（配色 + 明暗）
 *
 * 单一真相源：本文件负责读写＜html＞上的 data-accent / data-theme、
 * 持久化到 localStorage、跟随系统（prefers-color-scheme），并同步 Semi 深色
 * （Semi 靠 body[theme-mode=dark] 切换组件库自带深色变量）。
 *
 * CSS 侧：client/src/workspace.css 里 [data-accent] / [data-theme] 决定实际颜色，
 * 本文件只负责"开关"，不写任何颜色值。
 */

export type AccentKey = 'violet' | 'blue' | 'cyan' | 'green' | 'orange' | 'rose' | 'slate';
export type ThemeMode = 'light' | 'dark' | 'system';

export const ACCENTS: { key: AccentKey; label: string; swatch: string }[] = [
  { key: 'violet', label: '雅致紫', swatch: '#6745ca' },
  { key: 'blue', label: '商务蓝', swatch: '#2f6fed' },
  { key: 'cyan', label: '清透青', swatch: '#0f8f9e' },
  { key: 'green', label: '生机绿', swatch: '#1f9d63' },
  { key: 'orange', label: '暖阳橙', swatch: '#e07a2a' },
  { key: 'rose', label: '玫瑰红', swatch: '#d63f6c' },
  { key: 'slate', label: '沉稳灰', swatch: '#55607a' },
];

export const THEME_MODES: { key: ThemeMode; label: string }[] = [
  { key: 'light', label: '浅色' },
  { key: 'dark', label: '深色' },
  { key: 'system', label: '跟随系统' },
];

const ACCENT_STORAGE = 'workspace.accent';
const MODE_STORAGE = 'workspace.theme-mode';
const DEFAULT_ACCENT: AccentKey = 'violet';
const DEFAULT_MODE: ThemeMode = 'system';

function isValidAccent(value: unknown): value is AccentKey {
  return ACCENTS.some((item) => item.key === value);
}
function isValidMode(value: unknown): value is ThemeMode {
  return THEME_MODES.some((item) => item.key === value);
}

export function getAccent(): AccentKey {
  try {
    const stored = localStorage.getItem(ACCENT_STORAGE);
    return isValidAccent(stored) ? stored : DEFAULT_ACCENT;
  } catch {
    return DEFAULT_ACCENT;
  }
}

export function getMode(): ThemeMode {
  try {
    const stored = localStorage.getItem(MODE_STORAGE);
    return isValidMode(stored) ? stored : DEFAULT_MODE;
  } catch {
    return DEFAULT_MODE;
  }
}

/** system 模式下解析成实际明暗 */
function resolveDark(mode: ThemeMode): boolean {
  if (mode === 'dark') return true;
  if (mode === 'light') return false;
  return typeof window !== 'undefined'
    && window.matchMedia('(prefers-color-scheme: dark)').matches;
}

/** 把当前设置应用到 DOM（html 属性 + Semi 的 body[theme-mode]） */
export function applyTheme(): void {
  if (typeof document === 'undefined') return;
  const accent = getAccent();
  const mode = getMode();
  const dark = resolveDark(mode);

  const root = document.documentElement;
  root.dataset.accent = accent;
  root.dataset.theme = mode;
  // 让原生控件（滚动条、输入框）也跟着明暗
  root.style.colorScheme = dark ? 'dark' : 'light';

  // Semi 组件库深色：body[theme-mode]
  if (dark) document.body.setAttribute('theme-mode', 'dark');
  else document.body.removeAttribute('theme-mode');
}

export function setAccent(accent: AccentKey): void {
  try { localStorage.setItem(ACCENT_STORAGE, accent); } catch { /* Storage 可选 */ }
  applyTheme();
}

export function setMode(mode: ThemeMode): void {
  try { localStorage.setItem(MODE_STORAGE, mode); } catch { /* Storage 可选 */ }
  applyTheme();
}

/**
 * 初始化：首屏渲染前尽早调用一次 applyTheme()，避免深浅色闪烁；
 * 并在 system 模式下监听系统主题变化实时跟随。
 * 返回清理函数（React useEffect 可直接用）。
 */
export function initTheme(): () => void {
  applyTheme();
  if (typeof window === 'undefined' || !window.matchMedia) return () => {};
  const media = window.matchMedia('(prefers-color-scheme: dark)');
  const handler = () => {
    // 仅 system 模式才跟随系统变化
    if (getMode() === 'system') applyTheme();
  };
  media.addEventListener('change', handler);
  return () => media.removeEventListener('change', handler);
}
