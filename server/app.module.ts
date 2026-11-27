import { APP_FILTER } from '@nestjs/core';
import { Module, type DynamicModule, type Type } from '@nestjs/common';
import { PlatformModule } from '@lark-apaas/fullstack-nestjs-core';

import { IS_SERVER } from './common/deploy-mode';
import { StandaloneDatabaseModule } from './common/standalone-database.module';
import { StandaloneAuthModule } from './common/standalone-auth.module';
import { GlobalExceptionFilter } from './common/filters/exception.filter';
import { AdminModule } from './modules/admin/admin.module';
import { ViewModule } from './modules/view/view.module';

// 基础设施层：妙搭走 PlatformModule（身份/数据库/缓存/定时全包），
// 独立服务器只换数据库来源 + 本地适配层补齐。默认（含未设置）走平台，线上零影响。
const infraModule: Type | DynamicModule = IS_SERVER
  ? StandaloneDatabaseModule
  : PlatformModule.forRoot();

@Module({
  imports: [
    infraModule,
    // 独立服务器模式才挂登录/身份适配；妙搭模式完全不动
    ...(IS_SERVER ? [StandaloneAuthModule] : []),

    // ====== @route-section: business-modules START ======
    // 你的业务模块注册在这里。示例：import { HelloModule } ... 然后放 HelloModule
    // 注意：不要在这里放兜底路由模块（ViewModule 必须在最后）。
    AdminModule,
    // ====== @route-section: business-modules END ======

    // ⚠️ @route-order: last
    // ViewModule 是兜底路由（把所有非 API 请求渲染到前端入口），必须注册在最后。
    ViewModule,
  ],
  providers: [
    {
      provide: APP_FILTER,
      useClass: GlobalExceptionFilter,
    },
  ],
})
export class AppModule {}
