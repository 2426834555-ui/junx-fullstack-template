/**
 * 管理底座 API 封装
 * 所有请求走统一 http 层（妙搭/独立双形态自动切换），页面不直接 fetch。
 */
import { getJSON, postJSON, patchJSON, deleteJSON } from './http';
import type { WorkspaceAction, WorkspaceMenuKey, WorkspaceNavigation, WorkspaceRole, WorkspaceRoleInput } from '../../../shared/workspace-access';

export interface AppUser {
  user_id: string;
  user_name: string | null;
  phone: string | null;
  active: boolean;
  org_id: string | null;
  org_name?: string | null;
  position: string | null;
  post_key?: string | null;
  post_name?: string | null;
  email: string | null;
  created_at: string;
  updated_at: string;
  roles: string[];
  role_names?: Record<string, string>;
}

export interface OrgNode {
  org_id: string;
  org_name: string;
  parent_id: string | null;
  sort_order: number;
  remark: string | null;
  created_at: string;
}

export interface Overview {
  users: number;
  activeUsers: number;
  orgs: number;
  roles: number;
}

const BASE = '/api/admin';

export const adminApi = {
  session: () => getJSON<{ ok: boolean; data: CurrentUser }>('/api/admin/session').then((r) => r.data),
  listRoles: () => getJSON<{ ok: boolean; data: WorkspaceRole[] }>('/api/admin/roles').then((r) => r.data),
  createRole: (role: WorkspaceRoleInput & { key: string }) =>
    postJSON<{ ok: boolean; data: WorkspaceRole }>('/api/admin/roles', role).then((r) => r.data),
  updateRole: (key: string, role: WorkspaceRoleInput) =>
    patchJSON<{ ok: boolean; data: WorkspaceRole }>('/api/admin/roles/' + encodeURIComponent(key), role).then((r) => r.data),
  deleteRole: (key: string) => deleteJSON('/api/admin/roles/' + encodeURIComponent(key)),
  overview: () => getJSON<{ ok: boolean; data: Overview }>(`${BASE}/overview`).then((r) => r.data),
  orgDistribution: () =>
    getJSON<{ ok: boolean; data: Array<{ name: string; value: number }> }>(`${BASE}/org-distribution`).then((r) => r.data),
  listUsers: (query?: { keyword?: string; orgId?: string; status?: string; postKey?: string }) =>
    getJSON<{ ok: boolean; data: AppUser[] }>(`${BASE}/users`, query).then((r) => r.data),
  createUser: (body: Partial<AppUser> & { password?: string }) =>
    postJSON<{ ok: boolean; data: AppUser }>(`${BASE}/users`, body).then((r) => r.data),
  updateUser: (id: string, body: Partial<AppUser> & { password?: string }) =>
    patchJSON<{ ok: boolean; data: AppUser }>(`${BASE}/users/${id}`, body).then((r) => r.data),
  deleteUser: (id: string) => deleteJSON(`${BASE}/users/${id}`),
  setActive: (id: string, active: boolean) =>
    patchJSON<{ ok: boolean; data: AppUser }>(`${BASE}/users/${id}/active`, { active }).then((r) => r.data),
  resetPassword: (id: string, password: string) =>
    patchJSON(`${BASE}/users/${id}/password`, { password }),

  listOrgs: () => getJSON<{ ok: boolean; data: OrgNode[] }>(`${BASE}/orgs`).then((r) => r.data),
  createOrg: (body: { orgName: string; parentId?: string | null; sortOrder?: number; remark?: string }) =>
    postJSON<{ ok: boolean; data: OrgNode }>(`${BASE}/orgs`, body).then((r) => r.data),
  updateOrg: (id: string, body: Partial<{ orgName: string; parentId: string | null; sortOrder: number; remark: string }>) =>
    patchJSON<{ ok: boolean; data: OrgNode }>(`${BASE}/orgs/${id}`, body).then((r) => r.data),
  deleteOrg: (id: string) => deleteJSON(`${BASE}/orgs/${id}`),
};

export interface CurrentUser {
  userId: string;
  userName: string;
  roles: string[];
  mode: 'standalone' | 'miaoda';
  menus: WorkspaceMenuKey[];
  actions: WorkspaceAction[];
  navigation: WorkspaceNavigation[];
  canManage: boolean;
}

export const workspaceRolesQuery = {
  queryKey: ['workspace', 'roles'],
  queryFn: adminApi.listRoles,
};

export const workspaceSessionKey = ['workspace', 'session'];
