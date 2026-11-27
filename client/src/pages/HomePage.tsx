import React from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import Button from '@douyinfe/semi-ui/lib/es/button';
import { CircleAlert, CircleCheck, Network, RefreshCw, ShieldCheck, UsersRound } from 'lucide-react';
import { adminApi } from '../api/admin';
import { WorkspaceEmpty, WorkspacePageHeading } from '../components/workspace';
import { DashboardAccounts, DashboardDistribution, DashboardMetric, useReducedMotion } from '../components/workspace-dashboard';
import { useWorkspaceUser } from '../layouts/AppShell';
import { WORKSPACE_MENU_ICONS } from '../components/workspace-permissions';
import { pageByKey } from '../components/workspace-navigation';

const time = new Intl.DateTimeFormat('zh-CN', { hour: '2-digit', minute: '2-digit', second: '2-digit' });

export default function HomePage() {
  const user = useWorkspaceUser();
  const reduced = useReducedMotion();
  const canViewUsers = Boolean(user?.menus.includes('users'));
  const canViewOrgs = Boolean(user?.menus.includes('orgs'));
  const overview = useQuery({ queryKey: ['workspace', 'overview'], queryFn: adminApi.overview });
  const distribution = useQuery({ queryKey: ['workspace', 'distribution'], queryFn: adminApi.orgDistribution });
  const recent = useQuery({
    queryKey: ['workspace', 'users', 'recent'],
    queryFn: () => adminApi.listUsers().then((users) => users.slice(0, 5)),
    enabled: canViewUsers,
  });
  const fetching = overview.isFetching || distribution.isFetching || (canViewUsers && recent.isFetching);
  const error = overview.error || distribution.error || (canViewUsers ? recent.error : null);

  function refresh() {
    void overview.refetch();
    void distribution.refetch();
    if (canViewUsers) void recent.refetch();
  }

  const shortcuts = (user?.navigation ?? []).filter(({ key, visible }) => visible && ['users', 'roles', 'orgs', 'menus'].includes(key));
  const data = overview.data;

  return (
    <div className="workspace-dashboard" aria-busy={fetching}>
      <WorkspacePageHeading
        title="工作台"
        description={user?.userName ? "你好，" + user.userName : undefined}
        action={
          <div className="workspace-dashboard-refresh">
            {overview.dataUpdatedAt > 0 && <span>更新于 {time.format(overview.dataUpdatedAt)}</span>}
            <Button theme="light" icon={<RefreshCw size={16} />} loading={fetching} onClick={refresh}>刷新数据</Button>
          </div>
        }
      />

      {error && (
        <div className="workspace-notice" role="alert">
          <CircleAlert size={18} aria-hidden="true" />
          <div><strong>部分数据加载失败</strong><p>{error.message}</p></div>
          <button type="button" className="workspace-text-action" onClick={refresh} disabled={fetching}>重试</button>
        </div>
      )}

      <section className="workspace-panel workspace-stats" aria-label="关键数据">
        <DashboardMetric label="用户总数" value={data?.users} icon={UsersRound} tone="violet" to={canViewUsers ? '/users' : undefined} reduced={reduced} />
        <DashboardMetric label="启用账户" value={data?.activeUsers} icon={CircleCheck} tone="green" reduced={reduced} />
        <DashboardMetric label="部门数量" value={data?.orgs} icon={Network} tone="blue" to={canViewOrgs ? '/orgs' : undefined} reduced={reduced} />
        <DashboardMetric label="角色种类" value={data?.roles} icon={ShieldCheck} tone="amber" to={user?.canManage ? '/roles' : undefined} reduced={reduced} />
      </section>

      <div className="workspace-dashboard-grid">
        <DashboardDistribution values={distribution.data ?? []} loading={distribution.isPending} failed={distribution.isError} />
        <DashboardAccounts overview={data} loading={overview.isPending} failed={overview.isError} reduced={reduced} />

        {canViewUsers && (
          <section className="workspace-panel workspace-dashboard-panel">
            <header className="workspace-panel-heading">
              <div><h2>最近用户</h2><p>最近创建的账户</p></div>
              <Link className="workspace-text-action" to="/users">查看全部</Link>
            </header>
            {recent.data?.length ? (
              <ul className="workspace-recent-users">
                {recent.data.map((account) => (
                  <li key={account.user_id}>
                    <span className="workspace-avatar" aria-hidden="true">{(account.user_name || 'U').slice(0, 1)}</span>
                    <div className="workspace-person">
                      <strong>{account.user_name || '未命名用户'}</strong>
                      <span>{[account.phone, account.org_name || '未分配组织'].filter(Boolean).join(' · ')}</span>
                    </div>
                    <span className={'workspace-status ' + (account.active ? 'is-active' : '')}>{account.active ? '启用' : '停用'}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <WorkspaceEmpty icon={UsersRound} title={recent.isError ? '暂时无法显示数据' : recent.isPending ? '正在加载数据…' : '暂无用户'} />
            )}
          </section>
        )}

        {shortcuts.length > 0 && (
          <section className="workspace-panel workspace-dashboard-panel">
            <header className="workspace-panel-heading"><h2>快捷入口</h2></header>
            <div className="workspace-quick-actions">
              {shortcuts.map(({ key, label }) => {
                const { path } = pageByKey.get(key)!;
                const Icon = WORKSPACE_MENU_ICONS[key];
                return (
                  <Link to={path} key={key}>
                    <span className="workspace-stat-icon tone-violet"><Icon size={18} aria-hidden="true" /></span>
                    <strong>{label}</strong>
                  </Link>
                );
              })}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
