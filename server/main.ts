import { NestFactory } from '@nestjs/core';
import { Logger } from '@nestjs/common';
import { configureApp } from '@lark-apaas/fullstack-nestjs-core';
import { join } from 'path';
import { __express as hbsExpressEngine } from 'hbs';
import express from 'express';

import type { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.module';
import { IS_SERVER } from './common/deploy-mode';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    abortOnError: process.env.NODE_ENV !== 'development',
  });

  if (!IS_SERVER) {
    // 妙搭平台：原样走平台引导（身份注入 / 静态资源 / swagger / 网关前缀等）
    await configureApp(app, {
      disableSwagger: true,
    });
  } else {
    // 独立服务器：手动补齐 configureApp 里那套 express 基础设施
    app.use(express.json({ limit: '20mb' }));
    app.use(express.urlencoded({ limit: '20mb', extended: true }));
    app.set('trust proxy', true);
    // 前端资源：vite 产物在 dist/client，入口 HTML 在 dist/client/client/index.html
    app.useStaticAssets(join(process.cwd(), 'dist/client'), { prefix: '/' });
  }

  const logger = new Logger('Bootstrap');
  // 默认绑 0.0.0.0：独立部署要能被外部访问；妙搭平台会用自己的 SERVER_HOST 覆盖
  const host = process.env.SERVER_HOST || '0.0.0.0';
  const port = Number(process.env.SERVER_PORT || '3000');

  // 注册视图引擎, 渲染 client 目录下的 html 文件
  // 妙搭：平台约定 dist/client；独立：vite 精简构建的入口在 dist/client/client
  const viewsDir = IS_SERVER
    ? join(process.cwd(), 'dist/client/client')
    : join(process.cwd(), 'dist/client');
  app.setBaseViewsDir(viewsDir);
  app.setViewEngine('html');
  app.engine('html', hbsExpressEngine);

  await app.listen(port, host);
  logger.log(`Server running on ${host}:${port}`);
  logger.log(`API endpoints ready at http://${host}:${port}/api`);
}

bootstrap();
