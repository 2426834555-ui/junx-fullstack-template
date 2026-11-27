#!/usr/bin/env node
'use strict';

// 双发布全栈模板 · 统一发布入口（参数式）
//
// 设计目的：未来的 AI / 任何人 用同一条命令发布，不需要交互式选择。
// 参数式而非菜单式，是因为发版通常由 AI 调用，没有人来点菜单。
//
// 详见项目根目录 README.md「发布」章节。

const path = require('node:path');
const { spawnSync } = require('node:child_process');

const ROOT = path.resolve(__dirname, '..');
process.chdir(ROOT);

const HELP = `双发布全栈模板 · 统一发布入口

用法：
  npm run deploy -- --target=miaoda [--reason="说明"] [--dry-run]
  npm run deploy -- --target=server  [--out=release/server]

参数：
  --target=miaoda   发布到飞书妙搭（默认）。质检 -> push -> lark-cli 发正式版 -> 轮询
  --target=server   打普通服务器部署包到 release/server/
  --reason="..."    发布说明（仅 miaoda，写进 release-create 的 apply-reason）
  --dry-run         只跑质检，不推送不发布（仅 miaoda）
  --out=DIR         部署包输出目录（仅 server，默认 release/server）
  -h, --help        显示本帮助

AI 发布速查：
  发飞书妙搭正式版：npm run deploy -- --target=miaoda --reason="改了什么"
  先只做质检：      npm run deploy -- --target=miaoda --dry-run
  打服务器包：      npm run deploy -- --target=server

前置条件（miaoda）：
  - lark-cli 已安装且已授权
  - git remote origin 可用，会把 HEAD push 到 sprint/default
  - 质检不过会阻断发布；应急用 --skip-gate 见 scripts/release.sh

前置条件（server）：
  - node >= 18、npm
  - 首次部署需接通适配层，见 README「普通服务器模式」章节
`;

function parseArgs(argv) {
  const args = { target: 'miaoda', reason: '', dryRun: false, out: '', help: false };
  for (const a of argv) {
    if (a === '--help' || a === '-h') args.help = true;
    else if (a === '--dry-run') args.dryRun = true;
    else if (a.startsWith('--target=')) args.target = a.slice('--target='.length);
    else if (a.startsWith('--reason=')) args.reason = a.slice('--reason='.length);
    else if (a.startsWith('--out=')) args.out = a.slice('--out='.length);
    else {
      console.error(`未知参数：${a}\n`);
      console.error(HELP);
      process.exit(2);
    }
  }
  if (!['miaoda', 'server'].includes(args.target)) {
    console.error(`--target 只能是 miaoda 或 server，收到：${args.target}`);
    process.exit(2);
  }
  return args;
}

function run(cmd, cmdArgs) {
  console.log(`\n> ${cmd} ${cmdArgs.join(' ')}\n`);
  const r = spawnSync(cmd, cmdArgs, { stdio: 'inherit', cwd: ROOT, shell: false });
  if (r.error) {
    console.error(`命令执行失败：${r.error.message}`);
    return 1;
  }
  return r.status ?? 1;
}

const args = parseArgs(process.argv.slice(2));
if (args.help) {
  console.log(HELP);
  process.exit(0);
}

console.log(`发布目标：${args.target}`);

if (args.target === 'miaoda') {
  // 复用现有成熟发布链路：质检 -> git push -> lark-cli release-create -> release-get 轮询
  if (!args.reason && !args.dryRun) {
    console.error('发布飞书妙搭必须带 --reason="这次改了什么"（dry-run 可省略）');
    process.exit(2);
  }
  const relArgs = ['scripts/release.sh'];
  if (args.dryRun) relArgs.push('--dry-run');
  else relArgs.push('--reason', args.reason);
  process.exit(run('bash', relArgs));
} else {
  const sArgs = ['scripts/build-standalone.sh'];
  if (args.out) sArgs.push('--out', args.out);
  process.exit(run('bash', sArgs));
}
