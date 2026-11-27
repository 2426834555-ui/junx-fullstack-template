import React, { useEffect, useRef, useState } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import Button from '@douyinfe/semi-ui/lib/es/button';
import Dropdown from '@douyinfe/semi-ui/lib/es/dropdown';
import Input from '@douyinfe/semi-ui/lib/es/input';
import Modal from '@douyinfe/semi-ui/lib/es/modal';
import { ChevronDown, ChevronsUpDown, ExternalLink, Search, X } from 'lucide-react';
import { WORKSPACE_MENUS, WORKSPACE_SECTIONS, type WorkspaceNavigation, type WorkspaceSection } from '../../../shared/workspace-access';
import { workspaceMenuIcon } from './workspace-permissions';

export const pageByKey = new Map<string, (typeof WORKSPACE_MENUS)[number]>(WORKSPACE_MENUS.map((menu) => [menu.key, menu]));
const historyKey = 'workspace.open-pages';

/** 是否外链菜单：有 url 或标记 external */
export function isExternalMenu(page: WorkspaceNavigation): boolean {
  return Boolean(page.external || page.url);
}

function readHistory(): string[] {
  try {
    const keys: unknown = JSON.parse(sessionStorage.getItem(historyKey) ?? '[]');
    // 只保留内置页面 key（外链不进页签）
    return Array.isArray(keys) ? keys.filter((key): key is string => typeof key === 'string' && pageByKey.has(key)) : [];
  } catch {
    return [];
  }
}

export function SidebarNavigation({ pages, active, collapsed, onNavigate }: {
  pages: WorkspaceNavigation[];
  active?: string;
  collapsed: boolean;
  onNavigate: () => void;
}) {
  const [folded, setFolded] = useState<WorkspaceSection[]>([]);
  return (
    <nav className="workspace-nav" aria-label="主导航">
      {WORKSPACE_SECTIONS.map((section) => {
        const group = pages.filter((page) => page.group === section.key && page.visible);
        if (!group.length) return null;
        const open = collapsed || !folded.includes(section.key) || group.some(({ key }) => key === active);
        return (
          <div className="workspace-nav-section" key={section.key}>
            {!collapsed && (
              <button type="button" className="workspace-nav-section-title" aria-expanded={open}
                onClick={() => setFolded((current) => current.includes(section.key) ? current.filter((key) => key !== section.key) : [...current, section.key])}>
                {section.label}<ChevronDown size={13} aria-hidden="true" />
              </button>
            )}
            {open && group.map((page) => {
              const Icon = workspaceMenuIcon(page.key);
              if (isExternalMenu(page)) {
                return (
                  <a key={page.key} href={page.url} target="_blank" rel="noopener noreferrer"
                    className="workspace-nav-item" title={page.label} aria-label={page.label} onClick={onNavigate}>
                    <Icon size={17} strokeWidth={1.8} aria-hidden="true" /><span>{page.label}</span>
                  </a>
                );
              }
              return (
                <NavLink key={page.key} to={pageByKey.get(page.key)!.path} end className="workspace-nav-item" title={page.label} aria-label={page.label} onClick={onNavigate}>
                  <Icon size={17} strokeWidth={1.8} aria-hidden="true" /><span>{page.label}</span>
                </NavLink>
              );
            })}
          </div>
        );
      })}
    </nav>
  );
}

export function OpenPageTabs({ pages, active }: { pages: WorkspaceNavigation[]; active?: string }) {
  const [history, setHistory] = useState<string[]>(readHistory);
  const activeTab = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();
  const tabs = [...new Set<string>(['dashboard', ...history, ...(active ? [active] : [])])]
    .map((key) => pages.find((page) => page.key === key))
    .filter((page): page is WorkspaceNavigation => Boolean(page) && !isExternalMenu(page!));

  useEffect(() => {
    if (active && active !== 'dashboard' && pageByKey.has(active) && pages.some(({ key }) => key === active)) {
      setHistory((current) => current.includes(active) ? current : [...current, active]);
    }
  }, [active, pages]);

  useEffect(() => {
    try { sessionStorage.setItem(historyKey, JSON.stringify(history)); } catch { /* Storage is optional. */ }
  }, [history]);

  useEffect(() => {
    activeTab.current?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [active]);

  function close(next: string[]) {
    setHistory(next);
    if (active === 'dashboard' || (active && next.includes(active))) return;
    const page = tabs.find(({ key }) => next.includes(key)) ?? pages.find(({ key }) => key === 'dashboard') ?? pages.find(({ visible }) => visible && !isExternalMenu({ visible } as WorkspaceNavigation)) ?? pages[0];
    if (page && !isExternalMenu(page)) navigate(pageByKey.get(page.key)!.path, { replace: true });
  }

  if (!tabs.length) return null;
  return (
    <div className="workspace-tabs-bar">
      <nav className="workspace-open-tabs" aria-label="已打开页面">
        {tabs.map((page) => (
          <div key={page.key} className="workspace-open-tab" ref={active === page.key ? activeTab : undefined} data-active={active === page.key}>
            <NavLink to={pageByKey.get(page.key)!.path} end>{page.label}</NavLink>
            {page.key !== 'dashboard' && (
              <button type="button" className="workspace-tab-close" aria-label={'关闭' + page.label}
                onClick={() => close(tabs.filter(({ key }) => key !== page.key && key !== 'dashboard').map(({ key }) => key))}>
                <X size={13} aria-hidden="true" />
              </button>
            )}
          </div>
        ))}
      </nav>
      <Dropdown trigger="click" position="bottomRight" render={
        <Dropdown.Menu>
          <Dropdown.Item onClick={() => close(active && active !== 'dashboard' ? [active] : [])}>关闭其他页签</Dropdown.Item>
          <Dropdown.Item onClick={() => close([])}>关闭全部页签</Dropdown.Item>
        </Dropdown.Menu>
      }>
        <Button size="small" theme="borderless" icon={<ChevronsUpDown size={15} />} aria-label="页签操作" />
      </Dropdown>
    </div>
  );
}

export function WorkspaceMenuSearch({ pages }: { pages: WorkspaceNavigation[] }) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const navigate = useNavigate();
  const matches = pages.filter((page) => page.visible
    && (page.label + ' ' + (isExternalMenu(page) ? page.url ?? '' : pageByKey.get(page.key)?.path ?? '')).toLowerCase().includes(query.trim().toLowerCase()));

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setQuery('');
        setOpen(true);
      }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  function select(page: WorkspaceNavigation) {
    if (isExternalMenu(page) && page.url) {
      window.open(page.url, '_blank', 'noopener,noreferrer');
    } else {
      navigate(pageByKey.get(page.key)!.path);
    }
    setOpen(false);
  }

  return (
    <>
      <button className="workspace-nav-search" type="button" onClick={() => { setQuery(''); setOpen(true); }} aria-label="搜索菜单">
        <Search size={16} aria-hidden="true" /><span>搜索菜单</span><kbd>Ctrl K</kbd>
      </button>
      {open && (
        <Modal title="搜索菜单" visible className="workspace-dialog workspace-command" footer={null} width={446} onCancel={() => setOpen(false)}>
          <Input autoFocus aria-label="输入菜单名称" value={query} onChange={setQuery} prefix={<Search size={16} />}
            placeholder="输入菜单名称或路径" onEnterPress={() => { if (matches[0]) select(matches[0]); }} />
          <ul className="workspace-command-results">
            {matches.map((page) => {
              const Icon = workspaceMenuIcon(page.key);
              const external = isExternalMenu(page);
              return (
                <li key={page.key}>
                  <button type="button" onClick={() => select(page)}>
                    <Icon size={16} aria-hidden="true" />{page.label}
                    <span>{external ? <ExternalLink size={12} aria-label="外链" /> : pageByKey.get(page.key)?.path}</span>
                  </button>
                </li>
              );
            })}
            {!matches.length && <li className="workspace-command-empty">没有匹配的菜单</li>}
          </ul>
        </Modal>
      )}
    </>
  );
}
