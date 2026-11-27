import React, { useEffect, useState } from 'react';
import Dropdown from '@douyinfe/semi-ui/lib/es/dropdown';
import { Check, Monitor, Moon, Palette, Sun } from 'lucide-react';
import {
  ACCENTS, THEME_MODES, getAccent, getMode, setAccent, setMode,
  type AccentKey, type ThemeMode,
} from '../lib/theme';

const MODE_ICON = { light: Sun, dark: Moon, system: Monitor } as const;

/**
 * 外观设置入口（顶栏）。点击弹出面板：选配色色板 + 明暗模式。
 * 改动即时生效并写入 localStorage（由 lib/theme.ts 负责）。
 */
export function WorkspaceAppearance() {
  const [accent, setAccentState] = useState<AccentKey>(getAccent);
  const [mode, setModeState] = useState<ThemeMode>(getMode);

  // 跟随系统时若系统切换，DOM 已由 theme.ts 更新，这里同步面板选中态
  useEffect(() => {
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const sync = () => { setModeState(getMode()); setAccentState(getAccent()); };
    media.addEventListener('change', sync);
    return () => media.removeEventListener('change', sync);
  }, []);

  function chooseAccent(next: AccentKey) {
    setAccent(next);
    setAccentState(next);
  }
  function chooseMode(next: ThemeMode) {
    setMode(next);
    setModeState(next);
  }

  const panel = (
    <div className="workspace-appearance" role="group" aria-label="外观设置">
      <div className="workspace-appearance-section">
        <p className="workspace-appearance-title">主题色</p>
        <div className="workspace-appearance-swatches">
          {ACCENTS.map(({ key, label, swatch }) => (
            <button
              key={key}
              type="button"
              className="workspace-swatch"
              data-active={accent === key}
              aria-label={label}
              title={label}
              aria-pressed={accent === key}
              onClick={() => chooseAccent(key)}
            >
              <span className="workspace-swatch-dot" style={{ background: swatch }} />
              {accent === key && <Check size={13} strokeWidth={3} aria-hidden="true" />}
            </button>
          ))}
        </div>
      </div>
      <div className="workspace-appearance-section">
        <p className="workspace-appearance-title">明暗模式</p>
        <div className="workspace-appearance-modes">
          {THEME_MODES.map(({ key, label }) => {
            const Icon = MODE_ICON[key];
            return (
              <button
                key={key}
                type="button"
                className="workspace-mode-button"
                data-active={mode === key}
                aria-pressed={mode === key}
                onClick={() => chooseMode(key)}
              >
                <Icon size={15} aria-hidden="true" />{label}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );

  return (
    <Dropdown trigger="click" position="bottomRight" render={panel}>
      <button type="button" className="workspace-icon-button" aria-label="外观设置" title="外观设置">
        <Palette size={18} aria-hidden="true" />
      </button>
    </Dropdown>
  );
}
