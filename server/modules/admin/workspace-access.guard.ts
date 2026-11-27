import {
  ForbiddenException, Inject, Injectable, SetMetadata, UnauthorizedException,
  type CanActivate, type ExecutionContext,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import { isWorkspaceAdmin, type WorkspaceAction, type WorkspaceMenuKey } from '../../../shared/workspace-access';
import { ctxOf } from '../../common/auth-context';
import { WorkspaceAccessService } from './workspace-access.service';

type AccessRule = WorkspaceMenuKey | WorkspaceAction | 'session';
const ACCESS_KEY = 'workspace_access';
export const WorkspaceAccess = (access: AccessRule) => SetMetadata(ACCESS_KEY, access);

@Injectable()
export class WorkspaceAccessGuard implements CanActivate {
  constructor(
    @Inject(Reflector) private readonly reflector: Reflector,
    @Inject(WorkspaceAccessService) private readonly access: WorkspaceAccessService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const ctx = ctxOf(context.switchToHttp().getRequest<Request>());
    if (!ctx.userId) throw new UnauthorizedException('未登录或登录已失效');
    const required = this.reflector.get<AccessRule>(ACCESS_KEY, context.getHandler());
    if (required === 'session' || isWorkspaceAdmin(ctx.roles ?? [])) return true;
    if (required === 'notices:write') {
      if (await this.access.hasAction(ctx, required)) return true;
    } else if (required && await this.access.scopeFor(ctx, required)) {
      return true;
    }
    throw new ForbiddenException('无权限执行此操作');
  }
}
