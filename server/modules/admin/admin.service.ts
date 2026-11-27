/**
 * 管理底座 Service：用户 / 角色 / 组织结构
 *
 * 全部走 db.execute(sql`...`)，与妙搭平台注入的 drizzle 代理和独立模式的真实实例兼容。
 * 密码字段一律不对外返回。
 */
import { BadRequestException, ConflictException, ForbiddenException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { DRIZZLE_DATABASE, type PostgresJsDatabase } from '@lark-apaas/fullstack-nestjs-core';
import { sql } from 'drizzle-orm';
import { hashPassword } from '../../common/password';
import { accountFilter, departmentFilter, type AccountDataScope } from './workspace-data-scope';

export interface UserRow {
  user_id: string;
  user_name: string | null;
  phone: string | null;
  active: boolean;
  org_id: string | null;
  org_name?: string | null;
  position: string | null;
  post_key: string | null;
  post_name: string | null;
  email: string | null;
  created_at: string;
  updated_at: string;
  roles?: string[];
  role_names?: Record<string, string>;
}

export interface OrgRow {
  org_id: string;
  org_name: string;
  parent_id: string | null;
  sort_order: number;
  remark: string | null;
  created_at: string;
}

function rowsOf<T>(res: unknown): T[] {
  const rows = Array.isArray(res) ? res : (res as { rows?: unknown[] })?.rows ?? [];
  return rows as T[];
}

@Injectable()
export class AdminService {
  constructor(@Inject(DRIZZLE_DATABASE) private readonly db: PostgresJsDatabase) {}

  // ---------------- 用户 ----------------

  /** 用户列表（带角色与组织名） */
  async listUsers(query?: { keyword?: string; orgId?: string; status?: string; postKey?: string }, access?: AccountDataScope): Promise<UserRow[]> {
    const keyword = typeof query?.keyword === 'string' ? query.keyword.trim().slice(0, 100) : '';
    const orgId = typeof query?.orgId === 'string' ? query.orgId.trim() : '';
    // 用条件片段拼 where，避免把 NULL 参数写进 SQL 字面量导致语法错误
    const where = accountFilter(access);
    if (keyword) {
      where.append(sql` AND (u.user_name ILIKE ${'%' + keyword + '%'} OR u.phone ILIKE ${'%' + keyword + '%'})`);
    }
    if (orgId) {
      where.append(sql` AND u.org_id = ${orgId}`);
    }
    if (query?.status === 'active' || query?.status === 'inactive') {
      where.append(sql` AND u.active = ${query.status === 'active'}`);
    }
    if (typeof query?.postKey === 'string' && query.postKey) {
      where.append(sql` AND u.post_key = ${query.postKey}`);
    }
    const res = await this.db.execute(sql`
      SELECT u.user_id, u.user_name, u.phone, u.active, u.org_id,
             o.org_name, u.position, u.post_key, p.name AS post_name, u.email, u.created_at, u.updated_at,
             COALESCE(
               (SELECT array_agg(r.role ORDER BY r.role) FROM dim_app_role r WHERE r.user_id = u.user_id),
               ARRAY[]::text[]
             ) AS roles,
             COALESCE((
               SELECT jsonb_object_agg(r.role, d.name)
               FROM dim_app_role r JOIN dim_workspace_role d ON d.role = r.role
               WHERE r.user_id = u.user_id
             ), '{}'::jsonb) AS role_names
      FROM dim_app_user u
      LEFT JOIN dim_org o ON o.org_id = u.org_id
      LEFT JOIN dim_workspace_post p ON p.key = u.post_key
      WHERE ${where}
      ORDER BY u.created_at DESC
    `);
    return rowsOf<UserRow>(res).map((r) => this.sanitize(r));
  }

  /** 新建用户：user_id 用 nanoid 风格随机串，避免依赖外部 uuid */
  async createUser(input: {
    userName: string; phone: string; password?: string;
    orgId?: string | null; position?: string | null; postKey?: string | null; email?: string | null;
    roles?: string[];
  role_names?: Record<string, string>; active?: boolean;
  }): Promise<UserRow> {
    const name = input.userName?.trim();
    const phone = (input.phone || '').replace(/\D/g, '');
    if (!name) throw new BadRequestException('姓名不能为空');
    if (!/^1\d{10}$/.test(phone)) throw new BadRequestException('请输入合法的 11 位手机号');

    const exists = rowsOf<{ n: number }>(await this.db.execute(sql`
      SELECT count(*)::int AS n FROM dim_app_user WHERE phone = ${phone}
    `))[0];
    if (exists && Number(exists.n) > 0) throw new ConflictException('该手机号已存在');

    const userId = `u_${randomId()}`;
    const hash = input.password ? hashPassword(input.password) : null;
    if (input.orgId) await this.assertOrgExists(input.orgId);

    if (input.postKey) await this.assertPost(input.postKey);
    await this.db.execute(sql`
      WITH created AS (
        INSERT INTO dim_app_user (user_id, user_name, phone, active, org_id, position, post_key, email, password_hash)
        VALUES (${userId}, ${name}, ${phone}, ${input.active !== false}, ${input.orgId || null},
                ${input.position || null}, ${input.postKey || null}, ${input.email || null}, ${hash})
        RETURNING user_id
      )
      INSERT INTO dim_app_role (user_id, role)
      SELECT created.user_id, requested.role
      FROM created
      CROSS JOIN jsonb_array_elements_text(${JSON.stringify(input.roles ?? [])}::jsonb) requested(role)
    `);
    return this.getUser(userId);
  }

  /** 更新用户（不传 password 则保持原密码） */
  async updateUser(userId: string, input: {
    userName?: string; phone?: string; password?: string;
    orgId?: string | null; position?: string | null; postKey?: string | null; email?: string | null;
    roles?: string[];
  role_names?: Record<string, string>; active?: boolean;
  }): Promise<UserRow> {
    await this.assertUserExists(userId);
    if (input.orgId) await this.assertOrgExists(input.orgId);
    if (input.postKey) await this.assertPost(input.postKey, userId);
    if (input.phone) {
      const phone = input.phone.replace(/\D/g, '');
      if (!/^1\d{10}$/.test(phone)) throw new BadRequestException('请输入合法的 11 位手机号');
      const dup = rowsOf<{ n: number }>(await this.db.execute(sql`
        SELECT count(*)::int AS n FROM dim_app_user WHERE phone = ${phone} AND user_id <> ${userId}
      `))[0];
      if (dup && Number(dup.n) > 0) throw new ConflictException('该手机号已被其他用户使用');
      input.phone = phone;
    }
    const hash = input.password ? hashPassword(input.password) : null;

    // A concurrent update invalidates the row version so overlapping role sets cannot merge.
    const result = await this.db.execute(sql`
      WITH requested AS (
        SELECT role FROM jsonb_array_elements_text(${JSON.stringify(input.roles ?? [])}::jsonb) AS roles(role)
      ),
      updated AS (
        UPDATE dim_app_user SET
          user_name = COALESCE(${input.userName || null}, user_name),
          phone = COALESCE(${input.phone || null}, phone),
          active = COALESCE(${input.active ?? null}, active),
          org_id = CASE WHEN ${input.orgId === undefined} THEN org_id ELSE ${input.orgId || null} END,
          position = CASE WHEN ${input.position === undefined} THEN position ELSE ${input.position || null} END,
          post_key = CASE WHEN ${input.postKey === undefined} THEN post_key ELSE ${input.postKey || null} END,
          email = CASE WHEN ${input.email === undefined} THEN email ELSE ${input.email || null} END,
          password_hash = COALESCE(${hash}, password_hash),
          updated_at = now()
        WHERE user_id = ${userId}
          AND xmin = (SELECT snapshot.xmin FROM dim_app_user snapshot WHERE snapshot.user_id = ${userId})
        RETURNING user_id
      ),
      removed AS (
        DELETE FROM dim_app_role
        USING updated
        WHERE dim_app_role.user_id = updated.user_id
          AND ${input.roles !== undefined}
          AND NOT EXISTS (SELECT 1 FROM requested WHERE requested.role = dim_app_role.role)
      ),
      assigned AS (
        INSERT INTO dim_app_role (user_id, role)
        SELECT updated.user_id, requested.role FROM updated CROSS JOIN requested
        ON CONFLICT (user_id, role) DO NOTHING
      )
      SELECT user_id FROM updated
    `);
    if (!rowsOf(result).length) throw new ConflictException('用户已被修改，请刷新后重试');
    return this.getUser(userId);
  }

  /** 删除用户（角色关联随外键级联删除） */
  async deleteUser(userId: string): Promise<void> {
    await this.assertUserExists(userId);
    await this.db.execute(sql`DELETE FROM dim_app_user WHERE user_id = ${userId}`);
  }

  /** 启停用户 */
  async setActive(userId: string, active: boolean): Promise<UserRow> {
    await this.assertUserExists(userId);
    await this.db.execute(sql`
      UPDATE dim_app_user SET active = ${active}, updated_at = now() WHERE user_id = ${userId}
    `);
    return this.getUser(userId);
  }

  /** 重置密码 */
  async resetPassword(userId: string, password: string): Promise<void> {
    if (!password || password.length < 6) throw new BadRequestException('密码至少 6 位');
    await this.assertUserExists(userId);
    await this.db.execute(sql`
      UPDATE dim_app_user SET password_hash = ${hashPassword(password)}, updated_at = now()
      WHERE user_id = ${userId}
    `);
  }

  /** 获取用户详情（含角色） */
  async getUser(userId: string, access?: AccountDataScope): Promise<UserRow> {
    const res = await this.db.execute(sql`
      SELECT u.user_id, u.user_name, u.phone, u.active, u.org_id,
             o.org_name, u.position, u.post_key, p.name AS post_name, u.email, u.created_at, u.updated_at,
             COALESCE(
               (SELECT array_agg(r.role ORDER BY r.role) FROM dim_app_role r WHERE r.user_id = u.user_id),
               ARRAY[]::text[]
             ) AS roles,
             COALESCE((
               SELECT jsonb_object_agg(r.role, d.name)
               FROM dim_app_role r JOIN dim_workspace_role d ON d.role = r.role
               WHERE r.user_id = u.user_id
             ), '{}'::jsonb) AS role_names
      FROM dim_app_user u LEFT JOIN dim_org o ON o.org_id = u.org_id
      LEFT JOIN dim_workspace_post p ON p.key = u.post_key
      WHERE u.user_id = ${userId} AND ${accountFilter(access)}
    `);
    const row = rowsOf<UserRow>(res)[0];
    if (!row) throw new NotFoundException('用户不存在');
    return this.sanitize(row);
  }

  async assertEditableUser(userId: string, superAdmin: boolean): Promise<void> {
    if (superAdmin) return;
    const result = await this.db.execute(sql`
      SELECT 1 FROM dim_app_role WHERE user_id = ${userId} AND role = 'super_admin'
    `);
    if (rowsOf(result).length > 0) throw new ForbiddenException('仅超级管理员可以修改此账户');
  }

  private async assertUserExists(userId: string): Promise<void> {
    const res = await this.db.execute(sql`
      SELECT 1 FROM dim_app_user WHERE user_id = ${userId}
    `);
    if (rowsOf(res).length === 0) throw new NotFoundException('用户不存在');
  }

  private async assertOrgExists(orgId: string): Promise<void> {
    const res = await this.db.execute(sql`SELECT 1 FROM dim_org WHERE org_id = ${orgId}`);
    if (rowsOf(res).length === 0) throw new BadRequestException('组织不存在');
  }

  private async assertPost(key: string, userId?: string) {
    const result = await this.db.execute(sql`
      SELECT 1 FROM dim_workspace_post
      WHERE key = ${key} AND (enabled OR EXISTS (
        SELECT 1 FROM dim_app_user WHERE user_id = ${userId ?? null} AND post_key = ${key}
      ))
    `);
    if (!rowsOf(result).length) throw new BadRequestException('岗位不存在或已停用');
  }

  private sanitize(row: UserRow): UserRow {
    // 确保 password_hash 等敏感字段永不出现（SELECT 里本就没查，这里兜底）
    const { ...safe } = row as UserRow & { password_hash?: string };
    delete safe.password_hash;
    return safe;
  }

  // ---------------- 组织结构 ----------------

  async listOrgs(access?: AccountDataScope): Promise<OrgRow[]> {
    const result = await this.db.execute(sql`
      WITH allowed AS (${departmentFilter(access)})
      SELECT o.org_id, o.org_name,
        CASE WHEN parent.org_id IS NOT NULL THEN o.parent_id ELSE NULL END AS parent_id,
        o.sort_order, o.remark, o.created_at
      FROM dim_org o JOIN allowed a ON a.org_id = o.org_id
      LEFT JOIN allowed parent ON parent.org_id = o.parent_id
      ORDER BY o.sort_order, o.org_name
    `);
    return rowsOf<OrgRow>(result);
  }

  async createOrg(input: { orgName: string; parentId?: string | null; sortOrder?: number; remark?: string | null }): Promise<OrgRow> {
    const name = input.orgName?.trim();
    if (!name) throw new BadRequestException('组织名称不能为空');
    if (input.parentId) await this.assertOrgExists(input.parentId);
    const orgId = `org_${randomId()}`;
    await this.db.execute(sql`
      INSERT INTO dim_org (org_id, org_name, parent_id, sort_order, remark)
      VALUES (${orgId}, ${name}, ${input.parentId || null}, ${input.sortOrder ?? 0}, ${input.remark || null})
    `);
    return (await this.listOrgs()).find((o) => o.org_id === orgId)!;
  }

  async updateOrg(orgId: string, input: { orgName?: string; parentId?: string | null; sortOrder?: number; remark?: string | null }): Promise<OrgRow> {
    const current = rowsOf<OrgRow>(await this.db.execute(sql`SELECT * FROM dim_org WHERE org_id = ${orgId}`))[0];
    if (!current) throw new NotFoundException('组织不存在');
    // 防环：不能把自己或自己的后代设为父节点
    if (input.parentId) {
      if (input.parentId === orgId) throw new BadRequestException('上级组织不能是自己');
      const descendants = await this.descendantIds(orgId);
      if (descendants.includes(input.parentId)) throw new BadRequestException('上级组织不能是自己的下级');
      await this.assertOrgExists(input.parentId);
    }
    await this.db.execute(sql`
      UPDATE dim_org SET
        org_name   = COALESCE(${input.orgName || null}, org_name),
        parent_id  = CASE WHEN ${input.parentId === undefined} THEN parent_id ELSE ${input.parentId || null} END,
        sort_order = COALESCE(${input.sortOrder ?? null}, sort_order),
        remark     = CASE WHEN ${input.remark === undefined} THEN remark ELSE ${input.remark || null} END
      WHERE org_id = ${orgId}
    `);
    return (await this.listOrgs()).find((o) => o.org_id === orgId)!;
  }

  async deleteOrg(orgId: string): Promise<void> {
    const children = rowsOf<{ n: number }>(await this.db.execute(sql`
      SELECT count(*)::int AS n FROM dim_org WHERE parent_id = ${orgId}
    `))[0];
    if (children && Number(children.n) > 0) throw new BadRequestException('该组织下还有子组织，请先删除子组织');
    await this.db.execute(sql`DELETE FROM dim_org WHERE org_id = ${orgId}`);
  }

  /** 递归取所有后代 id（防环用） */
  private async descendantIds(orgId: string): Promise<string[]> {
    const res = await this.db.execute(sql`
      WITH RECURSIVE tree AS (
        SELECT org_id FROM dim_org WHERE parent_id = ${orgId}
        UNION ALL
        SELECT d.org_id FROM dim_org d JOIN tree t ON d.parent_id = t.org_id
      )
      SELECT org_id FROM tree
    `);
    return rowsOf<{ org_id: string }>(res).map((r) => r.org_id);
  }

  // ---------------- 概览统计 ----------------

  async overview(access?: AccountDataScope): Promise<{ users: number; activeUsers: number; orgs: number; roles: number }> {
    const res = await this.db.execute(sql`
      SELECT
        (SELECT count(*)::int FROM dim_app_user u WHERE ${accountFilter(access)}) AS users,
        (SELECT count(*)::int FROM dim_app_user u WHERE u.active AND ${accountFilter(access)}) AS active_users,
        (SELECT count(*)::int FROM (${departmentFilter(access)}) allowed) AS orgs,
        (SELECT count(*)::int FROM dim_workspace_role) AS roles
    `);
    const row = rowsOf<{ users: number; active_users: number; orgs: number; roles: number }>(res)[0];
    return {
      users: Number(row?.users ?? 0),
      activeUsers: Number(row?.active_users ?? 0),
      orgs: Number(row?.orgs ?? 0),
      roles: Number(row?.roles ?? 0),
    };
  }

  /** 组织人数分布（图表用） */
  async orgDistribution(access?: AccountDataScope): Promise<Array<{ name: string; value: number }>> {
    const res = await this.db.execute(sql`
      SELECT COALESCE(o.org_name, '未分配') AS name, count(*)::int AS value
      FROM dim_app_user u LEFT JOIN dim_org o ON o.org_id = u.org_id
      WHERE ${accountFilter(access)}
      GROUP BY COALESCE(o.org_name, '未分配') ORDER BY value DESC
    `);
    return rowsOf<{ name: string; value: number }>(res).map((r) => ({ name: r.name, value: Number(r.value) }));
  }
}

/** 生成短随机 id（避免引入 nanoid 运行时依赖） */
function randomId(): string {
  return Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
}
