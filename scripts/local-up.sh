#!/usr/bin/env bash
# ---------------------------------------------------------------------------
# 本地一键启动：数据库 + 独立版应用
#
#   bash scripts/local-up.sh
#
# 做三件事：
#   1. 数据库没起就起（用 C:/pgsql 的免安装版）
#   2. 检查数据库能连
#   3. 起独立版应用（前台，Ctrl+C 停止应用；数据库不会跟着停）
#
# 只想起数据库：  bash scripts/local-up.sh --db-only
# 停数据库：      bash scripts/local-up.sh --stop
# ---------------------------------------------------------------------------
set -uo pipefail

PG_BASE="${PG_BASE:-C:/pgsql}"
PGROOT="$PG_BASE/pgsql"
PGDATA="$PG_BASE/data"
PG_PORT="${PG_PORT:-5432}"
APP_DIR="$(cd "$(dirname "$0")/.." && pwd)/release/server"

say() { echo ""; echo "──── $* ────"; }
die() { echo "[x] $*" >&2; exit 1; }

[ -x "$PGROOT/bin/pg_ctl.exe" ] || die "找不到 $PGROOT/bin/pg_ctl.exe。先跑：bash scripts/init-local-pg.sh"

# 注意：不要把 "C:/..." 形式的目录塞进 PATH——Git Bash 下解析不可靠（会报 command not found），
# 统一用绝对路径调 exe。
PG_CTL="$PGROOT/bin/pg_ctl.exe"
PG_ISREADY="$PGROOT/bin/pg_isready.exe"

# ---------------------------------------------------------------- 停数据库
if [ "${1:-}" = "--stop" ]; then
  say "停止数据库"
  "$PG_CTL" -D "$PGDATA" stop -m fast || die "停止失败（可能本来就没在跑）"
  exit 0
fi

# ---------------------------------------------------------------- 起数据库
if "$PG_ISREADY" -h 127.0.0.1 -p "$PG_PORT" >/dev/null 2>&1; then
  echo "数据库已在运行（127.0.0.1:$PG_PORT）"
else
  say "启动数据库"
  "$PG_CTL" -D "$PGDATA" -l "$PG_BASE/server.log" \
    -o "-p $PG_PORT -c listen_addresses=127.0.0.1" -w start \
    || { echo "启动失败，日志尾部："; tail -20 "$PG_BASE/server.log"; exit 1; }
  echo "数据库已启动"
fi

[ "${1:-}" = "--db-only" ] && { echo "（--db-only 模式，到此为止）"; exit 0; }

# ---------------------------------------------------------------- 起应用
[ -d "$APP_DIR" ] || die "没找到部署包 $APP_DIR。先跑：npm run deploy -- --target=server"
[ -f "$APP_DIR/.env" ] || die "没找到 $APP_DIR/.env。复制 .env.example 改成实际配置"

PORT_LINE=$(grep -E '^SERVER_PORT=' "$APP_DIR/.env" | tail -1 | cut -d= -f2 | tr -d '[:space:]')
say "启动应用（端口 ${PORT_LINE:-3000}）"
cd "$APP_DIR" || die "进不去 $APP_DIR"
exec bash start.sh
