import React from 'react';
import { Navigate, Outlet, Route, Routes } from 'react-router-dom';

import AppShell from './layouts/AppShell';
import HomePage from './pages/HomePage';
import UsersPage from './pages/UsersPage';
import OrgsPage from './pages/OrgsPage';
import RolesPage from './pages/RolesPage';
import MenusPage from './pages/MenusPage';
import CatalogPage from './pages/CatalogPage';
import NoticesPage from './pages/NoticesPage';
import AuditPage from './pages/AuditPage';

/**
 * 模板路由骨架（Semi Design 工作台）
 *
 * 页面统一包在 AppShell（侧边栏 + 顶栏）里。
 * 新增业务页面：在 client/src/pages 建组件，下面加一条 <Route> 即可，
 * 菜单注册在 shared/workspace-access.ts，与后端授权共用。
 * 部署形态相关代码（index.tsx / api/http.ts / deploy-mode）完全不用动。
 */
const RoutesComponent = () => (
  <Routes>
    <Route element={<AppShell><Outlet /></AppShell>}>
      <Route index element={<HomePage />} />
      <Route path="users" element={<UsersPage />} />
      <Route path="orgs" element={<OrgsPage />} />
      <Route path="roles" element={<RolesPage />} />
      <Route path="menus" element={<MenusPage />} />
      <Route path="posts" element={<CatalogPage key="posts" kind="posts" />} />
      <Route path="dicts" element={<CatalogPage key="dicts" kind="dicts" />} />
      <Route path="settings" element={<CatalogPage key="settings" kind="settings" />} />
      <Route path="notices" element={<NoticesPage />} />
      <Route path="operations" element={<AuditPage key="operations" kind="operations" />} />
      <Route path="logins" element={<AuditPage key="logins" kind="logins" />} />
    </Route>
    <Route path="*" element={<Navigate to="/" replace />} />
  </Routes>
);

export default RoutesComponent;
