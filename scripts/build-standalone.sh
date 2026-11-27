#!/usr/bin/env bash
# 普通服务器模式 · 构建 + 打部署包
#
# 由 scripts/deploy.js --target=server 调用，也可单独执行：
#   bash scripts/build-standalone.sh [--out=release/server]
#
# 说明：
#   本脚本只负责「出产物 + 打部署包」，不改动任何业务代码。
#   独立运行所需的适配层（数据库注入 / 身份登录 / 请求层 / cron）
#   是否接通，会在结尾明确打印状态。见根目录 README「普通服务器模式」。

set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

OUT="$ROOT/release/server"
for arg in "$@"; do
  case "$arg" in
    --out=*) OUT="${arg#--out=}" ;;
  esac
done

echo "============================================"
echo " 普通服务器模式 · 构建部署包"
echo " 输出目录：$OUT"
echo "============================================"

# 1. 精简构建：不走平台的 build.sh（含 action-plugin / 路由生成 / 依赖裁剪）
# 直接调底层命令而非 npm run build:prod —— 后者含 "NODE_ENV=production xxx" 前缀，
# 在 Windows(cmd) 下不认；本脚本由 bash 执行，用 export 设环境变量才跨平台。
echo ""
echo "[1/4] 构建 server + client（精简，不依赖飞书平台步骤）"
export NODE_ENV=production
export NODE_OPTIONS="${NODE_OPTIONS:---max-old-space-size=8192}"
npx nest build
# 注入前端部署模式标记：用平台约定的 MIAODA_BUILD_TARGET=standalone，
# preset 会把它 define 成字面量，让 http.ts / index.tsx 切到独立模式（Bearer 鉴权 + 登录门禁）
export MIAODA_BUILD_TARGET=standalone
npx vite build --config vite.config.ts

# 2. 组装产物目录
echo ""
echo "[2/4] 组装部署产物"
# 不做整目录删除：受保护工作区对批量删除有拦截。
# 直接覆盖复制即可；同名文件被更新，多余的旧 hash 资源残留无害（不影响运行）。
mkdir -p "$OUT/dist"
cp -Rf dist/server "$OUT/dist/"
# shared/ 是空目录时 nest build 不会产出 dist/shared，直接 cp 会因 set -e 中断打包
if [ -d dist/shared ]; then
  cp -Rf dist/shared "$OUT/dist/"
else
  echo "  [info] dist/shared 未生成（shared/ 为空），跳过，不影响运行"
fi
if [ -d dist/client ]; then
  cp -Rf dist/client "$OUT/dist/"
fi

# 域名 + HTTPS 配置脚本随包带上，服务器上直接 bash scripts/setup-domain-ssl.sh
mkdir -p "$OUT/scripts"
cp -f scripts/setup-domain-ssl.sh "$OUT/scripts/"

# SQL 迁移随包带上：干净服务器装完要按文件名顺序执行建表，缺了就没法初始化
if [ -d migrations ]; then
  mkdir -p "$OUT/migrations"
  cp -f migrations/*.sql "$OUT/migrations/" 2>/dev/null || true
fi

# 3. 生成运行所需文件
echo ""
echo "[3/4] 生成部署配置"

cat > "$OUT/start.sh" <<'EOF'
#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
export NODE_ENV=production

# 裸机启动时自动加载同目录 .env（Docker 场景由 env_file 注入，此处不冲突）
# 需要 Node >= 20.6（--env-file 支持）；更老的 Node 请用 `export $(cat .env | xargs)`
if [ -f .env ]; then
  ENV_ARGS=(--env-file=.env)
else
  ENV_ARGS=()
  echo "[warn] 未找到 .env，将使用当前 shell 的环境变量启动"
fi

exec node "${ENV_ARGS[@]}" dist/server/main.js
EOF
chmod +x "$OUT/start.sh"

cat > "$OUT/.env.example" <<'EOF'
# ---- 必填 ----
DEPLOY_MODE=server
DATABASE_URL=postgres://appuser:change_me@localhost:5432/app_db
SERVER_HOST=0.0.0.0
SERVER_PORT=3000
JWT_SECRET=change-me-to-a-random-string

# ---- 身份登录（必填其一，见 README）----
LOGIN_PASSWORD=change-me          # 统一口令起步；名册里的手机号 + 这个口令登录
PASSWORD_MODE=fixed               # fixed=统一口令（已实现）| sms=短信验证码（未实现）
# JWT_SECRET 见上方，务必改成随机串
CRON_TZ_OFFSET=8                  # 催办 cron 时区偏移，默认东八区

# ---- 飞书通知（可选，不接也能用）----
# FEISHU_APP_ID=
# FEISHU_APP_SECRET=
EOF

cat > "$OUT/Dockerfile" <<'EOF'
FROM node:20-alpine
WORKDIR /app
COPY . .
RUN npm install --omit=dev
ENV NODE_ENV=production
EXPOSE 3000
CMD ["bash", "start.sh"]
EOF

cat > "$OUT/docker-compose.yml" <<'EOF'
services:
  app:
    build: .
    ports:
      - "3000:3000"
    env_file:
      - .env
    depends_on:
      - db
    restart: unless-stopped

  db:
    image: postgres:16-alpine
    environment:
      POSTGRES_DB: app_db
      POSTGRES_USER: appuser
      POSTGRES_PASSWORD: change-me
    volumes:
      - pgdata:/var/lib/postgresql/data
    restart: unless-stopped

volumes:
  pgdata:
EOF

# 精简 package.json：仅保留运行时依赖
# 注意：适配层新增用到的 postgres（驱动）/ jsonwebtoken 在源项目里是传递依赖，
#       不显式声明的话，独立包 npm install 后必然 module not found，所以这里补上。
node - "$OUT" <<'NODE'
const fs = require('fs');
const path = require('path');
const out = process.argv[2];
const pkg = JSON.parse(fs.readFileSync(path.join(process.cwd(), 'package.json'), 'utf8'));

// 适配层直依赖（源项目未声明，按已安装版本钉住）
const extra = {};
for (const name of ['postgres', 'jsonwebtoken', 'nanoid']) {
  try {
    const v = JSON.parse(fs.readFileSync(path.join(process.cwd(), 'node_modules', name, 'package.json'), 'utf8')).version;
    extra[name] = '^' + v;
  } catch {
    console.warn(`[warn] 未能读取 ${name} 的安装版本，独立包可能启动失败`);
  }
}

const slim = {
  name: pkg.name + '-standalone',
  version: pkg.version,
  private: true,
  scripts: { start: 'bash start.sh' },
  dependencies: { ...(pkg.dependencies || {}), ...extra },
};
fs.writeFileSync(path.join(out, 'package.json'), JSON.stringify(slim, null, 2) + '\n');
NODE

# 4. 状态检查 + 结论
echo ""
echo "[4/4] 适配层状态检查"
ADAPTER_OK=1
check() { grep -rq "$2" "$1" 2>/dev/null && echo "  [OK]   $3" || { echo "  [待接] $3"; ADAPTER_OK=0; }; }
check "$OUT/dist/server/main.js" "IS_SERVER" "启动引导按部署模式分支"
check "$OUT/dist/server/common/standalone-database.module.js" "DATABASE_URL" "独立数据库连接"
check "$OUT/dist/server/common/standalone-auth.module.js" "auth/login" "手机号登录接口"
check "$OUT/dist/server/modules/hello/standalone-cron.example.js" "setInterval" "独立定时示例"
# 前端产物：确认独立模式标记已编译进 bundle（残留 process.env.VITE_* 会崩）
if grep -rq "standalone_auth_token" "$OUT/dist/client/assets/" 2>/dev/null; then
  echo "  [OK]   前端独立模式（登录页 + Bearer 鉴权）"
else
  echo "  [待接] 前端独立模式未注入"; ADAPTER_OK=0
fi
if [ "$ADAPTER_OK" -eq 0 ]; then
  echo ""
  echo "注意：部分适配层未就绪，上线前请按 README「普通服务器模式」逐条接入。"
else
  echo ""
  echo "适配层已就绪，按下一步启动即可。"
fi

echo ""
echo "============================================"
echo " 完成：$OUT"
echo " 下一步：cd $OUT && cp .env.example .env  &&  docker compose up -d"
echo "============================================"
