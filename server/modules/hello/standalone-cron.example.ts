import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';

/**
 * 独立服务器模式 · 定时任务适配层示例
 *
 * 妙搭模式：用平台 @Automation 配置定时，本文件不注册、不生效。
 * 独立模式：用内置 setInterval + 5 段 cron 解析，避免引入 node-cron 依赖。
 *
 * 用法：
 *   1. 把下面的 doJob() 换成你的业务动作（通常是调某个 service）；
 *   2. 在 app.module.ts 里，仅独立模式挂上本 provider：
 *        ...(IS_SERVER ? [StandaloneDemoCron] : []),
 *   3. 在 .env 配 CRON_EXPR（如 "30 11 * * 5" = 每周五 11:30）与 CRON_TZ_OFFSET。
 */
@Injectable()
export class StandaloneDemoCron implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(StandaloneDemoCron.name);
  private timer?: ReturnType<typeof setInterval>;
  private lastRunKey = '';

  onModuleInit(): void {
    const tzOffset = Number(process.env.CRON_TZ_OFFSET || '8'); // 默认 Asia/Shanghai
    this.timer = setInterval(() => void this.tick(tzOffset), 30_000);
    this.logger.log('[cron] 独立模式定时器已启动（每 30s 检查）');
  }

  onModuleDestroy(): void {
    if (this.timer) clearInterval(this.timer);
  }

  private async tick(tzOffset: number): Promise<void> {
    const expr = process.env.CRON_EXPR;
    if (!expr) return;
    if (!this.matches(expr, tzOffset)) return;
    const key = new Date().toISOString().slice(0, 16);
    if (key === this.lastRunKey) return;
    this.lastRunKey = key;
    try {
      await this.doJob();
    } catch (e) {
      this.logger.error('[cron] 定时任务执行失败', e instanceof Error ? e.stack : String(e));
    }
  }

  /** 换成你的业务动作 */
  private async doJob(): Promise<void> {
    this.logger.log('[cron] 命中 cron，执行业务动作（示例）');
  }

  /** 解析标准 5 段 cron：分 时 日 月 周；支持 * 与逗号列表 */
  private matches(expr: string, tzOffset: number): boolean {
    const parts = expr.trim().split(/\s+/);
    if (parts.length !== 5) return false;
    const now = new Date(Date.now() + tzOffset * 3600_000);
    const values = [now.getUTCMinutes(), now.getUTCHours(), now.getUTCDate(), now.getUTCMonth() + 1, now.getUTCDay()];
    return parts.every((field, i) => {
      if (field === '*') return true;
      return field.split(',').some((v) => Number(v) === values[i]);
    });
  }
}
