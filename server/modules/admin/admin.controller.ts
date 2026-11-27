import {
  Body, Controller, Delete, Get, Inject, Param, Patch, Post, Query, UseGuards, UseInterceptors, ForbiddenException,
} from '@nestjs/common';
import { Ctx } from '../../common/roles.guard';
import { WorkspaceAuditInterceptor } from '../../common/workspace-audit';
import type { WorkspaceMenuKey } from '../../../shared/workspace-access';
import type { AppUserContext } from '../../common/auth-context';
import { AdminService } from './admin.service';
import { WorkspaceAccess, WorkspaceAccessGuard } from './workspace-access.guard';
import { WorkspaceAccessService } from './workspace-access.service';

@UseGuards(WorkspaceAccessGuard)
@UseInterceptors(WorkspaceAuditInterceptor)
@Controller('api/admin')
export class AdminController {
  constructor(
    @Inject(AdminService) private readonly admin: AdminService,
    @Inject(WorkspaceAccessService) private readonly access: WorkspaceAccessService,
  ) {}

  @WorkspaceAccess('session')
  @Get('session')
  async session(@Ctx() ctx: AppUserContext) {
    return { ok: true, data: await this.access.session(ctx) };
  }

  @WorkspaceAccess('dashboard')
  @Get('overview')
  async overview(@Ctx() ctx: AppUserContext) {
    return { ok: true, data: await this.admin.overview(await this.scope(ctx, 'dashboard')) };
  }

  @WorkspaceAccess('dashboard')
  @Get('org-distribution')
  async orgDistribution(@Ctx() ctx: AppUserContext) {
    return { ok: true, data: await this.admin.orgDistribution(await this.scope(ctx, 'dashboard')) };
  }

  @Get('roles')
  async listRoles() {
    return { ok: true, data: await this.access.listRoles() };
  }

  @Post('roles')
  async createRole(@Body() body: Record<string, unknown>) {
    return { ok: true, data: await this.access.createRole(body ?? {}) };
  }

  @Patch('roles/:key')
  async updateRole(@Param('key') key: string, @Body() body: Record<string, unknown>) {
    return { ok: true, data: await this.access.updateRole(key, body ?? {}) };
  }

  @Delete('roles/:key')
  async deleteRole(@Param('key') key: string) {
    await this.access.deleteRole(key);
    return { ok: true };
  }

  @WorkspaceAccess('users')
  @Get('users')
  async listUsers(@Ctx() ctx: AppUserContext, @Query('keyword') keyword?: string, @Query('orgId') orgId?: string, @Query('status') status?: string, @Query('postKey') postKey?: string) {
    return { ok: true, data: await this.admin.listUsers({ keyword, orgId, status, postKey }, await this.scope(ctx, 'users')) };
  }

  @Post('users')
  async createUser(@Ctx() ctx: AppUserContext, @Body() body: Record<string, unknown>) {
    const roles = await this.access.validateAssignment(body?.roles ?? [], Boolean(ctx.roles?.includes('super_admin')));
    return { ok: true, data: await this.admin.createUser({ ...body, roles } as never) };
  }

  @WorkspaceAccess('users')
  @Get('users/:id')
  async getUser(@Ctx() ctx: AppUserContext, @Param('id') id: string) {
    return { ok: true, data: await this.admin.getUser(id, await this.scope(ctx, 'users')) };
  }

  @Patch('users/:id')
  async updateUser(@Ctx() ctx: AppUserContext, @Param('id') id: string, @Body() body: Record<string, unknown>) {
    const superAdmin = Boolean(ctx.roles?.includes('super_admin'));
    await this.admin.assertEditableUser(id, superAdmin);
    const roles = body?.roles === undefined ? undefined : await this.access.validateAssignment(body.roles, superAdmin);
    return { ok: true, data: await this.admin.updateUser(id, { ...body, roles } as never) };
  }

  @Delete('users/:id')
  async deleteUser(@Ctx() ctx: AppUserContext, @Param('id') id: string) {
    await this.admin.assertEditableUser(id, Boolean(ctx.roles?.includes('super_admin')));
    await this.admin.deleteUser(id);
    return { ok: true };
  }

  @Patch('users/:id/active')
  async setActive(@Ctx() ctx: AppUserContext, @Param('id') id: string, @Body() body: { active: boolean }) {
    await this.admin.assertEditableUser(id, Boolean(ctx.roles?.includes('super_admin')));
    return { ok: true, data: await this.admin.setActive(id, Boolean(body?.active)) };
  }

  @Patch('users/:id/password')
  async resetPassword(@Ctx() ctx: AppUserContext, @Param('id') id: string, @Body() body: { password: string }) {
    await this.admin.assertEditableUser(id, Boolean(ctx.roles?.includes('super_admin')));
    await this.admin.resetPassword(id, body?.password);
    return { ok: true };
  }

  @WorkspaceAccess('orgs')
  @Get('orgs')
  async listOrgs(@Ctx() ctx: AppUserContext) {
    return { ok: true, data: await this.admin.listOrgs(await this.scope(ctx, 'orgs')) };
  }

  @Post('orgs')
  async createOrg(@Body() body: Record<string, unknown>) {
    return { ok: true, data: await this.admin.createOrg(body as never) };
  }

  @Patch('orgs/:id')
  async updateOrg(@Param('id') id: string, @Body() body: Record<string, unknown>) {
    return { ok: true, data: await this.admin.updateOrg(id, body as never) };
  }

  @Delete('orgs/:id')
  async deleteOrg(@Param('id') id: string) {
    return { ok: true, data: await this.admin.deleteOrg(id) };
  }

  private async scope(ctx: AppUserContext, menu: WorkspaceMenuKey) {
    const scope = await this.access.scopeFor(ctx, menu);
    if (!ctx.userId || !scope) throw new ForbiddenException('无权读取数据');
    return { userId: ctx.userId, scope };
  }
}
