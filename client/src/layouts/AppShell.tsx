import React, { createContext, useContext, useEffect, useState } from 'react';
import { Link, Navigate, useLocation } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import Button from '@douyinfe/semi-ui/lib/es/button';
import Dropdown from '@douyinfe/semi-ui/lib/es/dropdown';
import Spin from '@douyinfe/semi-ui/lib/es/spin';
import { ChevronDown, ChevronRight, CircleAlert, LogOut, Menu, PanelLeft, ShieldAlert, X } from 'lucide-react';
import { authToken } from '../api/http';
import { adminApi, workspaceSessionKey, type CurrentUser } from '../api/admin';
import { BRAND, applyBrandTitle } from '../lib/brand';
import { WorkspaceBrand, WorkspaceEmpty } from '../components/workspace';
import { OpenPageTabs, SidebarNavigation, WorkspaceMenuSearch, pageByKey } from '../components/workspace-navigation';
import { WorkspaceAppearance } from '../components/workspace-appearance';
import { WORKSPACE_MENUS, WORKSPACE_SECTIONS, type WorkspaceNavigation } from '../../../shared/workspace-access';

const CurrentUserContext = createContext<CurrentUser | null>(null);
const emptyNavigation: WorkspaceNavigation[] = [];
export const useWorkspaceUser = () => useContext(CurrentUserContext);

export default function AppShell({ children }: { children: React.ReactNode }) {
  const { pathname } = useLocation();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const session = useQuery({ queryKey: workspaceSessionKey, queryFn: adminApi.session, refetchOnWindowFocus: true });
  const user = session.data;
  const pages = user?.navigation ?? emptyNavigation;
  const page = WORKSPACE_MENUS.find(({ path }) => path === pathname);
  const current = pages.find(({ key }) => key === page?.key);
  const section = WORKSPACE_SECTIONS.find(({ key }) => key === current?.group);
  const firstPage = pages.find(({ visible, key }) => visible && pageByKey.has(key)) ?? pages[0];
  const fallbackPath = firstPage && pageByKey.has(firstPage.key) ? pageByKey.get(firstPage.key)?.path : undefined;

  useEffect(() => { applyBrandTitle(); }, []);
  useEffect(() => {
    setMobileOpen(false);
    window.scrollTo(0, 0);
  }, [pathname]);

  function logout() {
    authToken.clear();
    window.location.href = '/login';
  }

  function renderPage() {
    if (session.isPending) return <div className="workspace-session-state"><Spin size="large" tip="正在加载工作台…" /></div>;
    if (!user) {
      return (
        <div className="workspace-panel workspace-session-state">
          <WorkspaceEmpty icon={CircleAlert} title="工作台加载失败" description={session.error?.message} />
          <Button onClick={() => void session.refetch()} loading={session.isFetching}>重新加载</Button>
        </div>
      );
    }
    if (page && user.menus.includes(page.key)) {
      return <CurrentUserContext.Provider value={user}>{children}</CurrentUserContext.Provider>;
    }
    if (pathname === '/' && fallbackPath && fallbackPath !== '/') return <Navigate to={fallbackPath} replace />;
    return (
      <div className="workspace-panel workspace-session-state">
        <WorkspaceEmpty icon={ShieldAlert} title="当前账户无法查看此页面" description="请联系管理员分配菜单权限。" />
        {fallbackPath && <Link className="workspace-text-action" to={fallbackPath}>返回{firstPage?.label}</Link>}
      </div>
    );
  }

  return (
    <div className="workspace workspace-shell workspace-admin-shell" data-collapsed={collapsed} data-mobile-open={mobileOpen}>
      {mobileOpen && <button className="workspace-sidebar-backdrop" type="button" aria-label="关闭导航" onClick={() => setMobileOpen(false)} />}
      <aside className="workspace-sidebar" id="workspace-sidebar">
        <div className="workspace-sidebar-heading">
          <Link className="workspace-sidebar-brand" to={fallbackPath ?? '/'} aria-label={BRAND.name} onClick={() => setMobileOpen(false)}>
            <WorkspaceBrand compact={collapsed && !mobileOpen} />
          </Link>
          <Button className="workspace-mobile-close" theme="borderless" size="small" icon={<X size={17} />} aria-label="关闭导航" onClick={() => setMobileOpen(false)} />
        </div>
        <SidebarNavigation pages={pages} active={page?.key} collapsed={collapsed && !mobileOpen} onNavigate={() => setMobileOpen(false)} />
      </aside>

      <div className="workspace-main">
        <header className="workspace-header">
          <div className="workspace-header-left">
            <Button className="workspace-sidebar-toggle" theme="borderless" icon={<PanelLeft size={18} />} aria-label={collapsed ? '展开侧边栏' : '折叠侧边栏'} aria-controls="workspace-sidebar" aria-expanded={!collapsed} onClick={() => setCollapsed(!collapsed)} />
            <Button className="workspace-mobile-toggle" theme="borderless" icon={<Menu size={18} />} aria-label="打开导航" aria-controls="workspace-sidebar" aria-expanded={mobileOpen} onClick={() => setMobileOpen(!mobileOpen)} />
            <div className="workspace-breadcrumb">
              <span>{section?.label ?? BRAND.name}</span>
              {page && <><ChevronRight size={14} aria-hidden="true" /><strong>{current?.label ?? page.label}</strong></>}
            </div>
          </div>
          <div className="workspace-header-right">
            <WorkspaceMenuSearch pages={pages} />
            <WorkspaceAppearance />
            <Dropdown trigger="click" position="bottomRight" render={
              <Dropdown.Menu>
                <Dropdown.Item icon={<LogOut size={16} aria-hidden="true" />} onClick={logout}>退出登录</Dropdown.Item>
              </Dropdown.Menu>
            }>
              <button type="button" className="workspace-account" aria-label="账户菜单">
                <span className="workspace-avatar" aria-hidden="true">{(user?.userName || 'U').slice(0, 1)}</span>
                <span className="workspace-account-text"><strong>{user?.userName || '当前账户'}</strong></span>
                <ChevronDown size={15} aria-hidden="true" />
              </button>
            </Dropdown>
          </div>
        </header>
        <OpenPageTabs pages={pages} active={current?.key} />
        <main className="workspace-content">{renderPage()}</main>
      </div>
    </div>
  );
}
