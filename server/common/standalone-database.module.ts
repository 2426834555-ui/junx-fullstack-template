/**
 * 独立服务器模式的数据库模块
 *
 * 提供一个与妙搭平台同名的 DRIZZLE_DATABASE token，
 * 业务 service（@Inject(DRIZZLE_DATABASE)）无需任何改动即可工作。
 *
 * 平台注入的是「postgres-js drizzle 实例的代理」，业务只用到 db.execute(sql`...`)，
 * 这里直接给真实实例，execute 行为一致。
 */
import { Global, Module } from '@nestjs/common';
import { DRIZZLE_DATABASE } from '@lark-apaas/fullstack-nestjs-core';
import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';

@Global()
@Module({
  providers: [
    {
      provide: DRIZZLE_DATABASE,
      useFactory: () => {
        const url = process.env.DATABASE_URL;
        if (!url) {
          throw new Error('[standalone] 缺少 DATABASE_URL，无法连接数据库');
        }
        const client = postgres(url, { max: 10 });
        return drizzle(client);
      },
    },
  ],
  exports: [DRIZZLE_DATABASE],
})
export class StandaloneDatabaseModule {}
