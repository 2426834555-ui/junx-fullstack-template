import {
  CallHandler, ExecutionContext, HttpException, Inject, Injectable, Logger, Module, type NestInterceptor,
} from '@nestjs/common';
import { DRIZZLE_DATABASE, type PostgresJsDatabase } from '@lark-apaas/fullstack-nestjs-core';
import { sql } from 'drizzle-orm';
import type { Request, Response } from 'express';
import { tap } from 'rxjs';
import type { WorkspaceAuditEntry, WorkspaceAuditKind } from '../../shared/workspace-system';
import { ctxOf } from './auth-context';

@Injectable()
export class WorkspaceAuditService {
  private readonly logger = new Logger(WorkspaceAuditService.name);
  constructor(@Inject(DRIZZLE_DATABASE) private readonly db: PostgresJsDatabase) {}

  record(kind: WorkspaceAuditKind, actor: string, action: string, target: string, status: number) {
    void Promise.resolve(this.db.execute(sql`
      INSERT INTO fact_workspace_audit (kind, actor, action, target, status)
      VALUES (${kind}, ${actor.slice(0, 160)}, ${action.slice(0, 24)}, ${target.slice(0, 240)}, ${status})
    `)).catch(() => this.logger.warn('工作台审计记录写入失败'));
  }

  async list(kind: WorkspaceAuditKind, keyword: string, offset: number, limit: number) {
    const pattern = '%' + keyword + '%';
    const where = sql`kind = ${kind} AND (actor ILIKE ${pattern} OR target ILIKE ${pattern})`;
    const result = await this.db.execute(sql`
      SELECT id::text AS id, actor, action, target, status, created_at AS at
      FROM fact_workspace_audit WHERE ${where}
      ORDER BY created_at DESC, id DESC LIMIT ${limit} OFFSET ${offset}
    `);
    const countResult = await this.db.execute(sql`SELECT count(*)::int AS total FROM fact_workspace_audit WHERE ${where}`);
    const unpack = <T>(value: unknown): T[] => (Array.isArray(value) ? value : (value as { rows?: T[] })?.rows ?? []) as T[];
    return { entries: unpack<WorkspaceAuditEntry>(result), total: Number(unpack<{ total: number }>(countResult)[0]?.total ?? 0) };
  }
}

@Injectable()
export class WorkspaceAuditInterceptor implements NestInterceptor {
  constructor(@Inject(WorkspaceAuditService) private readonly audit: WorkspaceAuditService) {}

  intercept(context: ExecutionContext, next: CallHandler) {
    const req = context.switchToHttp().getRequest<Request>();
    if (!['POST', 'PATCH', 'DELETE'].includes(req.method)) return next.handle();
    const response = context.switchToHttp().getResponse<Response>();
    const ctx = ctxOf(req);
    const actor = ctx.userName || ctx.userId || '未知用户';
    return next.handle().pipe(tap({
      next: () => this.audit.record('operations', actor, req.method, req.path, response.statusCode),
      error: (error: unknown) => this.audit.record('operations', actor, req.method, req.path, error instanceof HttpException ? error.getStatus() : 500),
    }));
  }
}

@Module({
  providers: [WorkspaceAuditService, WorkspaceAuditInterceptor],
  exports: [WorkspaceAuditService, WorkspaceAuditInterceptor],
})
export class WorkspaceAuditModule {}
