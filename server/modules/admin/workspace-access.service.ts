import {
  BadRequestException, ConflictException, ForbiddenException, Inject, Injectable, NotFoundException,
} from '@nestjs/common';
import { DRIZZLE_DATABASE, type PostgresJsDatabase } from '@lark-apaas/fullstack-nestjs-core';
import { sql } from 'drizzle-orm';
import {
  DATA_SCOPES, isWorkspaceAdmin, WORKSPACE_MENUS, type WorkspaceAction, type WorkspaceDataScope, type WorkspaceMenuKey, type WorkspaceRole,
} from '../../../shared/workspace-access';
import type { AppUserContext } from '../../common/auth-context';
import { IS_SERVER } from '../../common/deploy-mode';
import { WorkspaceSystemService } from './workspace-system.service';

interface RoleRow {
  role: string;
  name: string;
  description: string;
  menus: string[];
  data_scope: WorkspaceDataScope;
  actions: string[];
  system: boolean;
  member_count: number;
}

const ASSIGNABLE_MENUS = WORKSPACE_MENUS.filter((menu) => menu.assignable);
const WORKSPACE_MENU_KEYS = WORKSPACE_MENUS.map(({ key }) => key);

function rowsOf<T>(result: unknown): T[] {
  return (Array.isArray(result) ? result : (result as { rows?: T[] })?.rows ?? []) as T[];
}

function assignableMenuKeys(keys: readonly string[]): WorkspaceMenuKey[] {
  return ASSIGNABLE_MENUS.filter((menu) => keys.includes(menu.key)).map(({ key }) => key);
}

function roleInput(input: Record<string, unknown>) {
  const name = typeof input.name === 'string' ? input.name.trim() : '';
  const description = typeof input.description === 'string' ? input.description.trim() : '';
  if (!name || name.length > 40) throw new BadRequestException('角色名称需为 1–40 个字符');
  if (description.length > 200) throw new BadRequestException('角色描述最多 200 个字符');
  if (!Array.isArray(input.menus) || input.menus.some((key) => !ASSIGNABLE_MENUS.some((menu) => menu.key === key))) {
    throw new BadRequestException('只能分配工作台、用户管理与组织结构的查看权限');
  }
  const menus = assignableMenuKeys(input.menus);
  const dataScope = input.dataScope;
  if (dataScope !== undefined && !DATA_SCOPES.some((scope) => scope.key === dataScope)) {
    throw new BadRequestException('数据范围无效');
  }
  const actions = input.actions;
  if (actions !== undefined && (!Array.isArray(actions) || actions.some((action) => action !== 'notices:write'))) {
    throw new BadRequestException('操作权限无效');
  }
  if (Array.isArray(actions) && actions.length && !menus.includes('notices')) throw new BadRequestException('请先勾选通知公告菜单');
  return { name, description, menus, dataScope: dataScope as WorkspaceDataScope | undefined, actions: actions === undefined ? undefined : [...new Set(actions as WorkspaceAction[])] };
}

function toRole(row: RoleRow): WorkspaceRole {
  return {
    key: row.role,
    name: row.name,
    description: row.description,
    system: row.system,
    menus: isWorkspaceAdmin([row.role]) ? WORKSPACE_MENU_KEYS : assignableMenuKeys(row.menus),
    dataScope: row.data_scope,
    actions: isWorkspaceAdmin([row.role]) || (row.menus.includes('notices') && row.actions.includes('notices:write')) ? ['notices:write'] : [],
    memberCount: Number(row.member_count),
  };
}

function stringArray(values: readonly string[]) {
  return sql`ARRAY(SELECT jsonb_array_elements_text(${JSON.stringify(values)}::jsonb))`;
}

interface AccountGrants {
  roles: string[];
  menus: Map<WorkspaceMenuKey, WorkspaceDataScope>;
  actions: WorkspaceAction[];
}

@Injectable()
export class WorkspaceAccessService {
  private readonly requestGrants = new WeakMap<AppUserContext, Promise<AccountGrants>>();

  constructor(
    @Inject(DRIZZLE_DATABASE) private readonly db: PostgresJsDatabase,
    @Inject(WorkspaceSystemService) private readonly system: WorkspaceSystemService,
  ) {}

  async session(ctx: AppUserContext) {
    const [grants, navigation] = await Promise.all([this.grants(ctx), this.system.navigation()]);
    const menus = WORKSPACE_MENU_KEYS.filter((key) => grants.menus.has(key));
    return {
      userId: ctx.userId,
      userName: ctx.userName || '',
      mode: IS_SERVER ? 'standalone' : 'miaoda',
      roles: grants.roles,
      menus,
      actions: grants.actions,
      // 内置页面菜单按角色权限过滤；外链菜单不过滤（所有登录用户可见）
      navigation: navigation.filter((item) => item.external || menus.includes(item.key as (typeof menus)[number])),
      canManage: isWorkspaceAdmin(grants.roles),
    };
  }

  async scopeFor(ctx: AppUserContext, menu: WorkspaceMenuKey): Promise<WorkspaceDataScope | undefined> {
    return (await this.grants(ctx)).menus.get(menu);
  }

  async hasAction(ctx: AppUserContext, action: WorkspaceAction): Promise<boolean> {
    return (await this.grants(ctx)).actions.includes(action);
  }

  private grants(ctx: AppUserContext) {
    const cached = this.requestGrants.get(ctx);
    if (cached) return cached;
    const requested = this.loadGrants(ctx);
    this.requestGrants.set(ctx, requested);
    return requested;
  }

  private async loadGrants(ctx: AppUserContext): Promise<AccountGrants> {
    const identityRoles = ctx.roles ?? [];
    if (isWorkspaceAdmin(identityRoles)) {
      return { roles: identityRoles, menus: new Map(WORKSPACE_MENU_KEYS.map((key) => [key, 'all'])), actions: ['notices:write'] };
    }
    const assignments = IS_SERVER ? identityRoles : rowsOf<{ role: string }>(await this.db.execute(sql`
      SELECT role FROM dim_app_role WHERE user_id = ${ctx.userId} AND role NOT IN ('admin', 'super_admin')
    `)).map(({ role }) => role);
    const result: AccountGrants = { roles: [...new Set([...identityRoles, ...assignments])], menus: new Map(), actions: [] };
    if (!assignments.length) return result;
    const roles = rowsOf<Pick<RoleRow, 'menus' | 'data_scope' | 'actions'>>(await this.db.execute(sql`
      SELECT menus, data_scope, actions FROM dim_workspace_role WHERE role = ANY(${stringArray(assignments)}) AND NOT system
    `));
    // Scope is calculated separately for each menu. A broader role for one menu does not widen another.
    for (const role of roles) {
      for (const key of assignableMenuKeys(role.menus)) {
        const current = result.menus.get(key);
        if (!current || DATA_SCOPES.findIndex(({ key }) => key === role.data_scope) < DATA_SCOPES.findIndex(({ key }) => key === current)) {
          result.menus.set(key, role.data_scope);
        }
      }
      if (role.menus.includes('notices') && role.actions.includes('notices:write')) result.actions = ['notices:write'];
    }
    return result;
  }

  async listRoles(): Promise<WorkspaceRole[]> {
    const result = await this.db.execute(sql`
      SELECT r.*,
        (SELECT count(*)::int FROM dim_app_role a WHERE a.role = r.role) AS member_count
      FROM dim_workspace_role r
      ORDER BY r.system DESC,
        CASE r.role WHEN 'admin' THEN 0 WHEN 'super_admin' THEN 1 WHEN 'user' THEN 2 ELSE 3 END,
        r.name, r.role
    `);
    return rowsOf<RoleRow>(result).map(toRole);
  }

  async createRole(input: Record<string, unknown>): Promise<WorkspaceRole> {
    const key = typeof input.key === 'string' ? input.key.trim() : '';
    if (!/^[a-z][a-z0-9_-]{1,39}$/.test(key)) throw new BadRequestException('角色标识需以小写字母开头，使用 2–40 位小写字母、数字、连字符或下划线');
    const { name, description, menus, dataScope, actions } = roleInput(input);
    const result = await this.db.execute(sql`
      INSERT INTO dim_workspace_role (role, name, description, menus, data_scope, actions)
      VALUES (${key}, ${name}, ${description}, ${stringArray(menus)}, ${dataScope ?? 'all'}, ${stringArray(actions ?? [])})
      ON CONFLICT (role) DO NOTHING
      RETURNING *, 0 AS member_count
    `);
    const row = rowsOf<RoleRow>(result)[0];
    if (!row) throw new ConflictException('该角色标识已存在');
    return toRole(row);
  }

  async updateRole(key: string, input: Record<string, unknown>): Promise<WorkspaceRole> {
    await this.assertCustomRole(key);
    const { name, description, menus, dataScope, actions } = roleInput(input);
    const result = await this.db.execute(sql`
      UPDATE dim_workspace_role r
      SET name = ${name}, description = ${description}, menus = ${stringArray(menus)},
          data_scope = COALESCE(${dataScope ?? null}, r.data_scope),
          actions = CASE WHEN NOT ${menus.includes('notices')} THEN ARRAY[]::text[]
                         WHEN ${actions === undefined} THEN r.actions ELSE ${stringArray(actions ?? [])} END
      WHERE r.role = ${key} AND NOT r.system
      RETURNING *, (SELECT count(*)::int FROM dim_app_role a WHERE a.role = r.role) AS member_count
    `);
    const row = rowsOf<RoleRow>(result)[0];
    if (!row) throw new NotFoundException('角色不存在');
    return toRole(row);
  }

  async deleteRole(key: string): Promise<void> {
    await this.assertCustomRole(key);
    try {
      const result = await this.db.execute(sql`DELETE FROM dim_workspace_role WHERE role = ${key} AND NOT system RETURNING role`);
      if (!rowsOf(result).length) throw new NotFoundException('角色不存在');
    } catch (error) {
      const detail = error as { code?: string; cause?: { code?: string } };
      if (detail.code === '23503' || detail.cause?.code === '23503') {
        throw new ConflictException('该角色仍分配给用户，请先在用户管理中移除分配');
      }
      throw error;
    }
  }

  private async assertCustomRole(key: string) {
    const result = await this.db.execute(sql`SELECT system FROM dim_workspace_role WHERE role = ${key}`);
    const row = rowsOf<{ system: boolean }>(result)[0];
    if (!row) throw new NotFoundException('角色不存在');
    if (row.system) throw new ForbiddenException('系统角色由系统管理');
  }

  async validateAssignment(input: unknown, canAssignSuperAdmin: boolean): Promise<string[]> {
    if (!Array.isArray(input) || input.some((role) => typeof role !== 'string' || !role.trim())) {
      throw new BadRequestException('角色列表无效');
    }
    const roles: string[] = [...new Set(input)];
    if (!canAssignSuperAdmin && roles.includes('super_admin')) throw new ForbiddenException('无权分配超级管理员角色');
    if (!roles.length) return roles;
    const result = await this.db.execute(sql`SELECT role FROM dim_workspace_role WHERE role = ANY(${stringArray(roles)})`);
    if (rowsOf(result).length !== roles.length) throw new BadRequestException('部分角色不存在，请刷新后重试');
    return roles;
  }
}
