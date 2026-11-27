/**
 * 身份上下文读取（双模式统一）
 *
 * 妙搭：平台网关注入 req.userContext（userId / roles / tenantId）
 * 独立：standalone-auth.module 的中间件解析 JWT 后注入同结构
 * 业务代码只调本文件的 helper，不关心当前是哪种部署形态。
 */
import type { Request } from 'express';

export interface AppUserContext {
  userId?: string;
  userName?: string;
  roles?: string[];
  tenantId?: string | number;
}

/** 从请求里读身份；无身份返回空对象（由调用方决定 401 还是放行） */
export function ctxOf(req: Request): AppUserContext {
  const ctx = (req as unknown as { userContext?: AppUserContext }).userContext;
  return ctx ?? {};
}

/** 当前用户是否拥有指定角色之一 */
export function hasAnyRole(ctx: AppUserContext, roles: string[]): boolean {
  const owned = new Set((ctx.roles ?? []).map((r) => String(r)));
  return roles.some((r) => owned.has(r));
}

/** 是否管理员（admin / super_admin 都算） */
export function isAdmin(ctx: AppUserContext): boolean {
  return hasAnyRole(ctx, ['admin', 'super_admin']);
}
