import { BadRequestException, ConflictException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { DRIZZLE_DATABASE, type PostgresJsDatabase } from '@lark-apaas/fullstack-nestjs-core';
import { sql } from 'drizzle-orm';
import { WORKSPACE_MENUS, WORKSPACE_SECTIONS, type WorkspaceNavigation } from '../../../shared/workspace-access';
import type { WorkspaceDictionaryItem, WorkspaceNotice } from '../../../shared/workspace-system';

export type WorkspaceCatalog = 'posts' | 'dicts' | 'settings';
const CATALOG = {
  posts: 'dim_workspace_post',
  dicts: 'dim_workspace_dictionary',
  settings: 'dim_workspace_setting',
};

function rows<T>(result: unknown): T[] {
  return (Array.isArray(result) ? result : (result as { rows?: T[] })?.rows ?? []) as T[];
}

function cleanText(value: unknown, label: string, max: number, required = false) {
  const text = typeof value === 'string' ? value.trim() : '';
  if ((required && !text) || text.length > max) throw new BadRequestException(label + '长度无效');
  return text;
}

function cleanKey(value: unknown) {
  const key = cleanText(value, '标识', 64, true);
  if (!/^[a-zA-Z0-9_][a-zA-Z0-9_.-]*$/.test(key)) throw new BadRequestException('标识只能包含字母、数字、点、下划线或连字符');
  return key;
}

function position(value: unknown) {
  if (!Number.isInteger(value) || Number(value) < 0 || Number(value) > 9999) throw new BadRequestException('排序需为 0–9999 的整数');
  return Number(value);
}

function pgCode(error: unknown): string | undefined {
  const detail = error as { code?: string; cause?: { code?: string } };
  return detail.cause?.code ?? detail.code;
}

@Injectable()
export class WorkspaceSystemService {
  constructor(@Inject(DRIZZLE_DATABASE) private readonly db: PostgresJsDatabase) {}

  async navigation(): Promise<WorkspaceNavigation[]> {
    const view = rows<{ menu_key: string; label: string; menu_group: WorkspaceNavigation['group']; sort_order: number; visible: boolean; menu_url: string | null }>(
      await this.db.execute(sql`SELECT * FROM dim_workspace_menu`),
    );
    const overrides = new Map(view.map((item) => [item.menu_key, item]));
    const builtinDesigns: WorkspaceNavigation[] = WORKSPACE_MENUS.map((menu) => {
      const override = overrides.get(menu.key);
      return {
        key: menu.key, label: override?.label ?? menu.label, group: override?.menu_group ?? menu.group,
        order: override?.sort_order ?? menu.order, visible: override?.visible ?? true,
      };
    });
    // 外链菜单：表里 menu_url 非空、且不是内置页面 key 的行
    const builtinKeys = new Set<string>(WORKSPACE_MENUS.map((menu) => menu.key));
    const externalMenus: WorkspaceNavigation[] = view
      .filter((row) => row.menu_url && !builtinKeys.has(row.menu_key))
      .map((row) => ({
        key: row.menu_key, label: row.label, group: row.menu_group,
        order: row.sort_order, visible: row.visible, url: row.menu_url ?? undefined, external: true,
      }));
    return [...builtinDesigns, ...externalMenus].sort((left, right) =>
      WORKSPACE_SECTIONS.findIndex((group) => group.key === left.group)
      - WORKSPACE_SECTIONS.findIndex((group) => group.key === right.group) || left.order - right.order);
  }

  async saveMenu(key: string, input: Record<string, unknown>): Promise<void> {
    const label = cleanText(input.label, '菜单名称', 40, true);
    if (!WORKSPACE_SECTIONS.some((group) => group.key === input.group)) throw new BadRequestException('目录无效');
    // 外链菜单可以编辑（label/group/order/visible/url），内置菜单也可以编辑
    const isBuiltin = WORKSPACE_MENUS.some((menu) => menu.key === key);
    const url = cleanText(input.url, '链接地址', 500);
    if (isBuiltin && url) throw new BadRequestException('内置页面菜单不能设置外链地址');
    const visible = input.visible === true || key === 'menus' || key === 'dashboard';
    if (isBuiltin) {
      await this.db.execute(sql`
        INSERT INTO dim_workspace_menu (menu_key, label, menu_group, sort_order, visible)
        VALUES (${key}, ${label}, ${input.group}, ${position(input.order)}, ${visible})
        ON CONFLICT (menu_key) DO UPDATE
        SET label = EXCLUDED.label, menu_group = EXCLUDED.menu_group, sort_order = EXCLUDED.sort_order, visible = EXCLUDED.visible
      `);
      return;
    }
    // 外链菜单：必须已存在（由 createMenu 创建），这里只更新
    const result = await this.db.execute(sql`
      UPDATE dim_workspace_menu
      SET label = ${label}, menu_group = ${input.group}, sort_order = ${position(input.order)}, visible = ${visible}, menu_url = ${url || null}
      WHERE menu_key = ${key} AND menu_url IS NOT NULL RETURNING menu_key
    `);
    if (!rows(result).length) throw new NotFoundException('外链菜单不存在');
  }

  /** 新增外链菜单：菜单表只存展示信息，指向外部 URL（新窗口打开） */
  async createMenu(input: Record<string, unknown>): Promise<void> {
    const label = cleanText(input.label, '菜单名称', 40, true);
    if (!WORKSPACE_SECTIONS.some((group) => group.key === input.group)) throw new BadRequestException('目录无效');
    const url = cleanText(input.url, '链接地址', 500, true);
    if (!/^https?:\/\//i.test(url)) throw new BadRequestException('链接地址需以 http:// 或 https:// 开头');
    const key = 'link-' + (globalThis.crypto?.randomUUID?.() ?? String(Date.now())).slice(0, 12).replace(/-/g, '');
    const result = await this.db.execute(sql`
      INSERT INTO dim_workspace_menu (menu_key, label, menu_group, sort_order, visible, menu_url)
      VALUES (${key}, ${label}, ${input.group}, ${position(input.order)}, ${input.visible === true}, ${url})
      ON CONFLICT DO NOTHING RETURNING menu_key
    `);
    if (!rows(result).length) throw new ConflictException('菜单创建失败，请重试');
  }

  /** 删除外链菜单（内置页面菜单不可删，只能隐藏） */
  async deleteMenu(key: string): Promise<void> {
    if (WORKSPACE_MENUS.some((menu) => menu.key === key)) throw new BadRequestException('内置页面菜单不可删除，请改为隐藏');
    const result = await this.db.execute(sql`DELETE FROM dim_workspace_menu WHERE menu_key = ${key} AND menu_url IS NOT NULL RETURNING menu_key`);
    if (!rows(result).length) throw new NotFoundException('外链菜单不存在');
  }

  async listCatalog(kind: WorkspaceCatalog) {
    const table = sql.identifier(CATALOG[kind]);
    const items = kind === 'dicts' ? sql`, (SELECT count(*)::int FROM dim_workspace_dictionary_item i WHERE i.dictionary_key = c.key) AS "itemCount"` : sql.empty();
    const order = kind === 'settings' ? sql`c.key` : sql`c.position, c.key`;
    return rows(await this.db.execute(sql`SELECT c.* ${items} FROM ${table} c ORDER BY ${order}`));
  }

  async saveCatalog(kind: WorkspaceCatalog, input: Record<string, unknown>, existingKey?: string) {
    const key = existingKey ?? cleanKey(input.key);
    const name = cleanText(input.name, '名称', 80, true);
    const description = cleanText(input.description, '备注', 300);
    const table = sql.identifier(CATALOG[kind]);
    const fields = kind === 'settings'
      ? { name, description, value: cleanText(input.value, '参数值', 3000) }
      : { name, description, position: position(input.position), enabled: input.enabled === true };
    const assignments = Object.entries(fields);
    const result = await this.db.execute(existingKey
      ? sql`UPDATE ${table} SET ${sql.join(assignments.map(([column, value]) => sql`${sql.identifier(column)} = ${value}`), sql`, `)} WHERE key = ${key} RETURNING key`
      : sql`INSERT INTO ${table} (key, ${sql.join(assignments.map(([column]) => sql.identifier(column)), sql`, `)})
             VALUES (${key}, ${sql.join(assignments.map(([, value]) => sql`${value}`), sql`, `)}) ON CONFLICT DO NOTHING RETURNING key`);
    if (!rows(result).length) {
      if (existingKey) throw new NotFoundException('条目不存在');
      throw new ConflictException('该标识已存在');
    }
  }

  async deleteCatalog(kind: WorkspaceCatalog, key: string) {
    try {
      const result = await this.db.execute(sql`DELETE FROM ${sql.identifier(CATALOG[kind])} WHERE key = ${key} RETURNING key`);
      if (!rows(result).length) throw new NotFoundException('条目不存在');
    } catch (error) {
      if (pgCode(error) === '23503') throw new ConflictException('已被用户使用，请先解除关联');
      throw error;
    }
  }

  async dictionaryItems(dictionaryKey: string): Promise<WorkspaceDictionaryItem[]> {
    return rows(await this.db.execute(sql`
      SELECT key, name, position, enabled FROM dim_workspace_dictionary_item
      WHERE dictionary_key = ${dictionaryKey} ORDER BY position, key
    `));
  }

  async saveDictionaryItem(dictionaryKey: string, input: Record<string, unknown>, existingKey?: string) {
    const key = existingKey ?? cleanKey(input.key);
    const name = cleanText(input.name, '名称', 80, true);
    const order = position(input.position);
    const enabled = input.enabled === true;
    try {
      const result = await this.db.execute(existingKey
        ? sql`UPDATE dim_workspace_dictionary_item SET name = ${name}, position = ${order}, enabled = ${enabled}
               WHERE dictionary_key = ${dictionaryKey} AND key = ${key} RETURNING key`
        : sql`INSERT INTO dim_workspace_dictionary_item (dictionary_key, key, name, position, enabled)
               VALUES (${dictionaryKey}, ${key}, ${name}, ${order}, ${enabled}) ON CONFLICT DO NOTHING RETURNING key`);
      if (!rows(result).length) {
        if (existingKey) throw new NotFoundException('字典选项不存在');
        throw new ConflictException('该字典选项的标识已存在');
      }
    } catch (error) {
      if (pgCode(error) === '23503') throw new NotFoundException('字典不存在');
      throw error;
    }
  }

  async deleteDictionaryItem(dictionaryKey: string, key: string) {
    const result = await this.db.execute(sql`
      DELETE FROM dim_workspace_dictionary_item WHERE dictionary_key = ${dictionaryKey} AND key = ${key} RETURNING key
    `);
    if (!rows(result).length) throw new NotFoundException('字典选项不存在');
  }

  async listNotices(all: boolean): Promise<WorkspaceNotice[]> {
    return rows(await this.db.execute(sql`
      SELECT key, title, content, published, updated_at AS "updatedAt" FROM dim_workspace_notice
      WHERE ${all} OR published ORDER BY updated_at DESC, key
    `));
  }

  async saveNotice(input: Record<string, unknown>, existingKey?: string) {
    const title = cleanText(input.title, '标题', 120, true);
    const content = cleanText(input.content, '正文', 8000, true);
    const published = input.published === true;
    const result = await this.db.execute(existingKey
      ? sql`UPDATE dim_workspace_notice SET title = ${title}, content = ${content}, published = ${published}, updated_at = now()
            WHERE key = ${existingKey} RETURNING key`
      : sql`INSERT INTO dim_workspace_notice (key, title, content, published)
            VALUES (${crypto.randomUUID()}, ${title}, ${content}, ${published}) RETURNING key`);
    if (!rows(result).length) throw new NotFoundException('公告不存在');
  }

  async deleteNotice(key: string) {
    const result = await this.db.execute(sql`DELETE FROM dim_workspace_notice WHERE key = ${key} RETURNING key`);
    if (!rows(result).length) throw new NotFoundException('公告不存在');
  }
}
