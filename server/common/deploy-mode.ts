/**
 * 部署模式判定（单一真相源）
 *
 * - miaoda（默认）：飞书妙搭平台，身份/数据库/定时全部由平台提供
 * - server：普通 Node 服务器，走本地适配层
 *
 * 所有分支都以「非 server 即 miaoda」为原则，保证现有妙搭部署零影响。
 */

export type DeployMode = 'miaoda' | 'server';

export function getDeployMode(): DeployMode {
  return (process.env.DEPLOY_MODE || '').toLowerCase() === 'server' ? 'server' : 'miaoda';
}

export const IS_SERVER = getDeployMode() === 'server';
