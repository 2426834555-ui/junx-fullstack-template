import {
  Body, Controller, Delete, Get, Inject, Param, Patch, Post, Query, UseGuards, UseInterceptors, NotFoundException,
} from '@nestjs/common';
import type { AppUserContext } from '../../common/auth-context';
import { Ctx } from '../../common/roles.guard';
import { WorkspaceAuditInterceptor, WorkspaceAuditService } from '../../common/workspace-audit';
import { WorkspaceAccess, WorkspaceAccessGuard } from './workspace-access.guard';
import { WorkspaceAccessService } from './workspace-access.service';
import { WorkspaceSystemService, type WorkspaceCatalog } from './workspace-system.service';

function catalog(key: string): WorkspaceCatalog {
  if (key === 'posts' || key === 'dicts' || key === 'settings') return key;
  throw new NotFoundException('目录不存在');
}

@UseGuards(WorkspaceAccessGuard)
@UseInterceptors(WorkspaceAuditInterceptor)
@Controller('api/admin/system')
export class WorkspaceSystemController {
  constructor(
    @Inject(WorkspaceSystemService) private readonly system: WorkspaceSystemService,
    @Inject(WorkspaceAccessService) private readonly access: WorkspaceAccessService,
    @Inject(WorkspaceAuditService) private readonly audit: WorkspaceAuditService,
  ) {}

  @Get('navigation')
  async navigation() {
    return { ok: true, data: await this.system.navigation() };
  }

  @Patch('navigation/:key')
  async saveMenu(@Param('key') key: string, @Body() body: Record<string, unknown>) {
    await this.system.saveMenu(key, body ?? {});
    return { ok: true };
  }

  @Post('navigation')
  async createMenu(@Body() body: Record<string, unknown>) {
    await this.system.createMenu(body ?? {});
    return { ok: true };
  }

  @Delete('navigation/:key')
  async deleteMenu(@Param('key') key: string) {
    await this.system.deleteMenu(key);
    return { ok: true };
  }

  @Get('catalog/:kind')
  async listCatalog(@Param('kind') kind: string) {
    return { ok: true, data: await this.system.listCatalog(catalog(kind)) };
  }

  @Post('catalog/:kind')
  async createCatalog(@Param('kind') kind: string, @Body() body: Record<string, unknown>) {
    await this.system.saveCatalog(catalog(kind), body ?? {});
    return { ok: true };
  }

  @Patch('catalog/:kind/:key')
  async updateCatalog(@Param('kind') kind: string, @Param('key') key: string, @Body() body: Record<string, unknown>) {
    await this.system.saveCatalog(catalog(kind), body ?? {}, key);
    return { ok: true };
  }

  @Delete('catalog/:kind/:key')
  async deleteCatalog(@Param('kind') kind: string, @Param('key') key: string) {
    await this.system.deleteCatalog(catalog(kind), key);
    return { ok: true };
  }

  @Get('dictionary/:dictionary/items')
  async dictionaryItems(@Param('dictionary') dictionary: string) {
    return { ok: true, data: await this.system.dictionaryItems(dictionary) };
  }

  @Post('dictionary/:dictionary/items')
  async createDictionaryItem(@Param('dictionary') dictionary: string, @Body() body: Record<string, unknown>) {
    await this.system.saveDictionaryItem(dictionary, body ?? {});
    return { ok: true };
  }

  @Patch('dictionary/:dictionary/items/:key')
  async updateDictionaryItem(@Param('dictionary') dictionary: string, @Param('key') key: string, @Body() body: Record<string, unknown>) {
    await this.system.saveDictionaryItem(dictionary, body ?? {}, key);
    return { ok: true };
  }

  @Delete('dictionary/:dictionary/items/:key')
  async deleteDictionaryItem(@Param('dictionary') dictionary: string, @Param('key') key: string) {
    await this.system.deleteDictionaryItem(dictionary, key);
    return { ok: true };
  }

  @WorkspaceAccess('notices')
  @Get('notices')
  async notices(@Ctx() ctx: AppUserContext) {
    return { ok: true, data: await this.system.listNotices(await this.access.hasAction(ctx, 'notices:write')) };
  }

  @WorkspaceAccess('notices:write')
  @Post('notices')
  async createNotice(@Body() body: Record<string, unknown>) {
    await this.system.saveNotice(body ?? {});
    return { ok: true };
  }

  @WorkspaceAccess('notices:write')
  @Patch('notices/:key')
  async updateNotice(@Param('key') key: string, @Body() body: Record<string, unknown>) {
    await this.system.saveNotice(body ?? {}, key);
    return { ok: true };
  }

  @WorkspaceAccess('notices:write')
  @Delete('notices/:key')
  async deleteNotice(@Param('key') key: string) {
    await this.system.deleteNotice(key);
    return { ok: true };
  }

  @Get('audit/:kind')
  async auditPage(@Param('kind') kind: string, @Query('keyword') keyword?: string, @Query('page') page?: string) {
    if (kind !== 'operations' && kind !== 'logins') throw new NotFoundException('日志类型不存在');
    const index = Math.min(100000, Math.max(1, Number.parseInt(page || '1', 10) || 1));
    return { ok: true, data: await this.audit.list(kind, typeof keyword === 'string' ? keyword.slice(0, 120) : '', (index - 1) * 20, 20) };
  }
}
