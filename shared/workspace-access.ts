export const WORKSPACE_SECTIONS = [
  { key: 'workspace', label: '工作空间' },
  { key: 'system', label: '系统管理' },
  { key: 'monitor', label: '系统监控' },
] as const;

export type WorkspaceSection = (typeof WORKSPACE_SECTIONS)[number]['key'];

export const WORKSPACE_MENUS = [
  { key: 'dashboard', path: '/', label: '工作台', description: '查看账户统计与部门分布', assignable: true, group: 'workspace', order: 10 },
  { key: 'users', path: '/users', label: '用户管理', description: '管理用户与角色分配', assignable: true, group: 'system', order: 10 },
  { key: 'roles', path: '/roles', label: '角色管理', description: '配置菜单授权与数据范围', assignable: false, group: 'system', order: 20 },
  { key: 'menus', path: '/menus', label: '菜单管理', description: '设置菜单名称、归类、顺序与显隐', assignable: false, group: 'system', order: 30 },
  { key: 'orgs', path: '/orgs', label: '部门管理', description: '维护部门树与上下级关系', assignable: true, group: 'system', order: 40 },
  { key: 'posts', path: '/posts', label: '岗位管理', description: '维护岗位及其状态', assignable: false, group: 'system', order: 50 },
  { key: 'dicts', path: '/dicts', label: '字典管理', description: '维护字典类型和选项', assignable: false, group: 'system', order: 60 },
  { key: 'settings', path: '/settings', label: '参数管理', description: '集中维护业务参数', assignable: false, group: 'system', order: 70 },
  { key: 'notices', path: '/notices', label: '通知公告', description: '管理草稿和已发布公告', assignable: true, group: 'system', order: 80 },
  { key: 'operations', path: '/operations', label: '操作日志', description: '查询管理操作及执行结果', assignable: false, group: 'monitor', order: 10 },
  { key: 'logins', path: '/logins', label: '登录日志', description: '查看独立模式登录结果', assignable: false, group: 'monitor', order: 20 },
] as const satisfies readonly {
  key: string; path: string; label: string; description: string; assignable: boolean; group: WorkspaceSection; order: number;
}[];

export type WorkspaceMenu = (typeof WORKSPACE_MENUS)[number];
export type WorkspaceMenuKey = WorkspaceMenu['key'];
/**
 * 导航项。
 * - 内置页面菜单：key 为 WorkspaceMenuKey，无 url，走前端路由（pageByKey 有对应页面）
 * - 外链菜单：key 为后端生成的 link-xxxx，url 非空，导航时新窗口打开
 */
export interface WorkspaceNavigation {
  key: WorkspaceMenuKey | string;
  label: string;
  group: WorkspaceSection;
  order: number;
  visible: boolean;
  /** 外链地址：非空表示外链菜单（新窗口打开），内置页面菜单为空 */
  url?: string;
  /** 是否外链菜单（前端渲染用，后端返回时会带上） */
  external?: boolean;
}

export const DATA_SCOPES = [
  { key: 'all', label: '全部数据' },
  { key: 'department_tree', label: '本部门及下级部门' },
  { key: 'department', label: '本部门' },
  { key: 'self', label: '仅本人' },
] as const;
export type WorkspaceDataScope = (typeof DATA_SCOPES)[number]['key'];

export function isWorkspaceAdmin(roles: readonly string[]): boolean {
  return roles.includes('admin') || roles.includes('super_admin');
}

export type WorkspaceAction = 'notices:write';

export interface WorkspaceRole {
  key: string;
  name: string;
  description: string;
  system: boolean;
  menus: WorkspaceMenuKey[];
  dataScope: WorkspaceDataScope;
  actions: WorkspaceAction[];
  memberCount: number;
}

export type WorkspaceRoleInput = Pick<WorkspaceRole, 'name' | 'description' | 'menus' | 'dataScope' | 'actions'>;
