/**
 * 独立服务器模式 · 身份适配层
 *
 * 妙搭模式：req.userContext 由平台网关注入，这里完全不介入。
 * 独立模式：手机号登录 -> 查 dim_app_user 名册 -> 签发 JWT -> 中间件解析 JWT
 *           并把 userContext 塞回 req，业务 controller 的 ctxOf(req) 零改动。
 *
 * 口令策略（可升级）：
 *   PASSWORD_MODE=fixed  -> 用 .env 的 LOGIN_PASSWORD 统一口令（内网起步最简单）
 *   PASSWORD_MODE=sms    -> 预留，接短信服务商后填（当前未实现，会明确报错）
 */
import {
  BadRequestException,
  Body,
  Controller,
  Get,
  HttpException,
  Inject,
  Injectable,
  MiddlewareConsumer,
  Module,
  NestModule,
  NestMiddleware,
  Post,
  Req,
  UnauthorizedException,
} from '@nestjs/common';
import type { NextFunction, Request, Response } from 'express';
import { DRIZZLE_DATABASE, type PostgresJsDatabase } from '@lark-apaas/fullstack-nestjs-core';
import { sql } from 'drizzle-orm';
import jwt from 'jsonwebtoken';
import { verifyPassword } from './password';
import { WorkspaceAuditModule, WorkspaceAuditService } from './workspace-audit';

const JWT_SECRET = () => process.env.JWT_SECRET || 'dev-only-secret-change-me';
const TOKEN_TTL = '7d';

export interface ServerUserCtx {
  userId?: string;
  roles?: string[];
  tenantId?: string;
  userName?: string;
}

function secret(): string {
  return JWT_SECRET();
}

@Injectable()
export class AuthService {
  constructor(@Inject(DRIZZLE_DATABASE) private readonly db: PostgresJsDatabase) {}

  /** 手机号登录：名册里有这条手机号才放行，返回 JWT 与基本信息 */
  async login(phone: string, password: string): Promise<{ token: string; userId: string; userName: string; roles: string[] }> {
    const normalized = (phone || '').replace(/\D/g, '');
    if (!normalized) throw new BadRequestException('请提供手机号');
    if (!password) throw new BadRequestException('请提供口令');

    const mode = (process.env.PASSWORD_MODE || 'fixed').toLowerCase();
    if (mode === 'sms') {
      throw new BadRequestException('短信验证码模式尚未接入，请改用 fixed 口令模式');
    }

    const res = await this.db.execute(sql`
      SELECT user_id, user_name, phone, active, password_hash
      FROM dim_app_user WHERE phone = ${normalized} LIMIT 1
    `);
    const rows = (Array.isArray(res) ? res : (res as { rows?: unknown[] }).rows ?? []) as Array<{
      user_id: string; user_name: string | null; phone: string;
      active: boolean; password_hash: string | null;
    }>;
    const user = rows[0];
    if (!user) throw new UnauthorizedException('该手机号不在人员名册中，请联系管理员导入');
    if (!user.active) throw new UnauthorizedException('账号已停用，请联系管理员');

    // 密码策略：用户有独立密码哈希时优先校验；否则回退 .env 共享口令（兼容存量部署）
    if (user.password_hash) {
      if (!verifyPassword(password, user.password_hash)) throw new UnauthorizedException('口令不正确');
    } else {
      const expected = process.env.LOGIN_PASSWORD;
      if (!expected) throw new BadRequestException('服务端未配置 LOGIN_PASSWORD，且该用户未设置独立密码');
      if (password !== expected) throw new UnauthorizedException('口令不正确');
    }

    const roles = await this.rolesOf(user.user_id);
    const token = jwt.sign(
      { sub: user.user_id, name: user.user_name || '', roles },
      secret(),
      { expiresIn: TOKEN_TTL },
    );
    return { token, userId: user.user_id, userName: user.user_name || '', roles };
  }

  private async rolesOf(userId: string): Promise<string[]> {
    // 模板默认只查通用角色表。若你的业务另有角色来源，按下面注释扩展即可：
    //   UNION SELECT role FROM <你的业务角色表> WHERE user_id = ${userId}
    const res = await this.db.execute(sql`
      SELECT role FROM dim_app_role WHERE user_id = ${userId}
    `);
    const rows = (Array.isArray(res) ? res : (res as { rows?: unknown[] }).rows ?? []) as Array<{ role: string }>;
    return rows.map((r) => r.role).filter(Boolean);
  }

  /** 解析 JWT，返回 userContext；验签失败/过期返回 null */
  verify(token: string): ServerUserCtx | null {
    try {
      const payload = jwt.verify(token, secret()) as { sub?: string; name?: string; roles?: string[] };
      if (!payload.sub) return null;
      return {
        userId: payload.sub,
        userName: payload.name,
        roles: Array.isArray(payload.roles) ? payload.roles : [],
        tenantId: 'standalone',
      };
    } catch {
      return null;
    }
  }

  /**
   * 实时身份校验：查库确认账号仍 active，并以库里最新角色为准。
   * 解决「停用账号旧 token 仍可用」「角色变更后要等 token 过期」的问题。
   * 账号被删除/停用时返回 null，中间件据此拒绝请求。
   */
  async resolveLiveContext(token: string): Promise<ServerUserCtx | null> {
    const ctx = this.verify(token);
    if (!ctx?.userId) return null;
    const res = await this.db.execute(sql`
      SELECT active FROM dim_app_user WHERE user_id = ${ctx.userId} LIMIT 1
    `);
    const rows = (Array.isArray(res) ? res : (res as { rows?: unknown[] }).rows ?? []) as Array<{ active: boolean }>;
    if (!rows[0]?.active) return null;
    return { ...ctx, roles: await this.rolesOf(ctx.userId) };
  }
}

@Controller('api/auth')
export class AuthController {
  constructor(
    @Inject(AuthService) private readonly auth: AuthService,
    @Inject(WorkspaceAuditService) private readonly audit: WorkspaceAuditService,
  ) {}

  /** POST /api/auth/login  { phone, password } */
  @Post('login')
  async login(@Body() body: { phone?: string; password?: string }) {
    const phone = typeof body?.phone === 'string' ? body.phone.replace(/\D/g, '') : '';
    const masked = phone.length === 11 ? phone.slice(0, 3) + '****' + phone.slice(-4) : '未知账户';
    try {
      const data = await this.auth.login(phone, typeof body?.password === 'string' ? body.password : '');
      this.audit.record('logins', masked, 'LOGIN', '独立模式', 201);
      return { ok: true, data };
    } catch (error) {
      this.audit.record('logins', masked, 'LOGIN', '独立模式', error instanceof HttpException ? error.getStatus() : 500);
      throw error;
    }
  }

  /** GET /api/auth/me  当前登录用户（前端工作台用） */
  @Get('me')
  me(@Req() req: Request) {
    const ctx = (req as unknown as { userContext?: ServerUserCtx }).userContext;
    if (!ctx?.userId) throw new UnauthorizedException('未登录');
    return {
      ok: true,
      data: {
        userId: ctx.userId,
        userName: ctx.userName || '',
        roles: ctx.roles ?? [],
        mode: 'standalone',
      },
    };
  }
}

/**
 * userContext 注入中间件：
 * 从 Authorization: Bearer <jwt> 解析身份，挂到 req.userContext。
 * 未带 token 不拦截（让 controller 自己决定，和平台行为一致）；
 * 带坏 token 则清空身份，避免冒充。
 */
@Injectable()
export class UserContextMiddleware implements NestMiddleware {
  constructor(private readonly auth: AuthService) {}

  async use(req: Request, res: Response, next: NextFunction): Promise<void> {
    const raw = req.headers['authorization'] || '';
    const match = /^Bearer\s+(.+)$/i.exec(String(raw));
    if (match) {
      try {
        // 实时查库：账号停用/删除/角色变更后，旧 token 立即失效或按最新角色鉴权
        const ctx = await this.auth.resolveLiveContext(match[1]);
        if (!ctx) {
          res.status(401).json({ error: { code: 401, message: '登录已失效，请重新登录', timestamp: Date.now() } });
          return;
        }
        // 平台的 Express Request.userContext 类型把 tenantId 定为 number，
        // 独立模式无租户概念，用宽松结构注入即可（业务只读 userId/roles/userName）
        (req as unknown as { userContext: ServerUserCtx }).userContext = ctx;
      } catch {
        res.status(401).json({ error: { code: 401, message: '登录已失效，请重新登录', timestamp: Date.now() } });
        return;
      }
    }
    next();
  }
}

@Module({
  imports: [WorkspaceAuditModule],
  controllers: [AuthController],
  providers: [AuthService, UserContextMiddleware],
  exports: [AuthService, UserContextMiddleware],
})
export class StandaloneAuthModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    consumer.apply(UserContextMiddleware).forRoutes('*');
  }
}
