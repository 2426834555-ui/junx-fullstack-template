import React from 'react';
import Tag from '@douyinfe/semi-ui/lib/es/tag';
import { BookOpen, BriefcaseBusiness, Check, ClipboardList, LayoutDashboard, Link2, ListTree, LockKeyhole, LogIn, Megaphone, Network, Settings2, ShieldCheck, UsersRound } from 'lucide-react';
import { WORKSPACE_MENUS, type WorkspaceMenuKey, type WorkspaceNavigation } from '../../../shared/workspace-access';

export const WORKSPACE_MENU_ICONS = {
  dashboard: LayoutDashboard,
  users: UsersRound,
  orgs: Network,
  roles: ShieldCheck,
  menus: ListTree,
  posts: BriefcaseBusiness,
  dicts: BookOpen,
  settings: Settings2,
  notices: Megaphone,
  operations: ClipboardList,
  logins: LogIn,
};

/**
 * 按 key 取图标：内置页面菜单用映射表；外链菜单等自定义 key 用 Link2 兜底。
 * 统一入口，避免各处 `WORKSPACE_MENU_ICONS[key]` 因 key 不在表里而 undefined 崩溃。
 */
export function workspaceMenuIcon(key: string) {
  return (WORKSPACE_MENU_ICONS as Record<string, typeof LayoutDashboard>)[key] ?? Link2;
}

export function WorkspacePermissionList({ keys, labels }: { keys: WorkspaceMenuKey[]; labels?: WorkspaceNavigation[] }) {
  return (
    <ul className="workspace-permissions">
      {WORKSPACE_MENUS.map((menu) => {
        const Icon = WORKSPACE_MENU_ICONS[menu.key];
        const visible = keys.includes(menu.key);
        return (
          <li key={menu.key}>
            <span className="workspace-permission-icon"><Icon size={19} strokeWidth={1.8} aria-hidden="true" /></span>
            <span className="workspace-permission-copy">
              <strong>{labels?.find(({ key }) => key === menu.key)?.label ?? menu.label}</strong>
              <span>{menu.description}</span>
            </span>
            <Tag color={visible ? 'green' : 'grey'} className="workspace-permission-tag">
              {visible ? <Check size={13} aria-hidden="true" /> : <LockKeyhole size={12} aria-hidden="true" />}
              {visible ? '可查看' : '不可查看'}
            </Tag>
          </li>
        );
      })}
    </ul>
  );
}
