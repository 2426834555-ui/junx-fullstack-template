/**
 * 角色守卫：声明式保护管理接口
 *
 * 用法：
 *   @UseGuards(RolesGuard)
 *   @RequireRoles('admin')
 *   @Get('users') ...
 *
 * 未登录 -> 401；已登录但角色不足 -> 403（前端据此区分跳转登录 / 显示无权限）。
 * 两种部署形态共用：妙搭读平台注入的 roles，独立读 JWT 里的 roles。
 */
import {
  CanActivate,
  createParamDecorator,
  ExecutionContext,
  ForbiddenException,
  Inject,
  SetMetadata,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import { ctxOf, hasAnyRole, type AppUserContext } from './auth-context';

export const ROLES_KEY = 'required_roles';
export const RequireRoles = (...roles: string[]) => SetMetadata(ROLES_KEY, roles);

/** 把 userContext 直接注入成 controller 参数：@Ctx() ctx: AppUserContext */
export const Ctx = createParamDecorator((_data: unknown, ctx: ExecutionContext): AppUserContext => {
  const req = ctx.switchToHttp().getRequest<Request>();
  return ctxOf(req);
});

export class RolesGuard implements CanActivate {
  // SWC 构建不生成设计期元数据，必须显式 @Inject 才能注入 Reflector
  constructor(@Inject(Reflector) private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const required = this.reflector.getAllAndOverride<string[]>(ROLES_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!required || required.length === 0) return true;

    const req = context.switchToHttp().getRequest<Request>();
    const ctx = ctxOf(req);
    if (!ctx.userId) throw new UnauthorizedException('未登录或登录已失效');
    if (!hasAnyRole(ctx, required)) throw new ForbiddenException('无权限执行此操作');
    return true;
  }
}
