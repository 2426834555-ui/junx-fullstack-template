#!/usr/bin/env bash
# ---------------------------------------------------------------------------
# 本地 PostgreSQL 一键起库（Windows · 免安装版，不需要管理员权限）
#
# 为什么用这个：EDB 的官方安装器在「用户名/临时目录含中文 + zh-CN 区域 + 无管理员」
# 的环境下会反复失败（服务账户创建、中文路径 icacls 都会挂）。免安装版完全绕开安装器。
#
#   bash scripts/init-local-pg.sh
#
# 想换目录：PG_BASE=C:/pgdata bash scripts/init-local-pg.sh
# 想换密码：PG_PASSWORD=xxx DB_PASSWORD=yyy bash scripts/init-local-pg.sh
#
# 做完之后 DATABASE_URL 就是脚本末尾打印的那行，填进 .env 即可。
# ---------------------------------------------------------------------------
set -uo pipefail

PG_VERSION="${PG_VERSION:-17.6-1}"
PG_BASE="${PG_BASE:-C:/pgsql}"          # 必须是纯 ASCII 路径
PGROOT="$PG_BASE/pgsql"
PGDATA="$PG_BASE/data"
PG_PORT="${PG_PORT:-5432}"
PG_PASSWORD="${PG_PASSWORD:-postgres}"  # postgres 超级用户密码
DB_NAME="${DB_NAME:-app_db}"
BSDTAR="/c/Windows/System32/tar.exe"

say() { echo ""; echo "──── $* ────"; }
fail() { echo "[x] $*" >&2; exit 1; }

# ---------------------------------------------------------------------------
say "0/6 环境检查"
case "$PG_BASE" in
  *[!a-zA-Z0-9:/._-]*) fail "PG_BASE 含非 ASCII 字符（$PG_BASE）。PostgreSQL 在中文路径下容易出问题，请指定 C:/pgsql 这类纯英文路径" ;;
esac
[ -x "$BSDTAR" ] || fail "找不到 $BSDTAR（Windows 10+ 自带 bsdtar，用于解压 zip）"
echo "安装目录: $PGROOT"
echo "数据目录: $PGDATA"
echo "端口    : $PG_PORT"
echo "数据库  : $DB_NAME"

# ---------------------------------------------------------------------------
say "1/6 准备程序文件"
if [ -x "$PGROOT/bin/pg_ctl.exe" ]; then
  echo "已存在，跳过下载"
else
  mkdir -p "$PG_BASE" || fail "无法创建 $PG_BASE（权限不足？换一个可写目录）"
  ZIP="$PG_BASE/pg-binaries.zip"
  URL="https://get.enterprisedb.com/postgresql/postgresql-${PG_VERSION}-windows-x64-binaries.zip"
  if [ ! -f "$ZIP" ]; then
    echo "下载 $URL"
    curl -L --retry 3 --retry-delay 2 -o "$ZIP" "$URL" || fail "下载失败，检查网络/代理"
  fi
  echo "解压（约 1~5 分钟，文件很多，耐心等）"
  "$BSDTAR" -xf "$ZIP" -C "$PG_BASE" || fail "解压失败"
  [ -x "$PGROOT/bin/pg_ctl.exe" ] || fail "解压后没找到 $PGROOT/bin/pg_ctl.exe，请检查压缩包结构"
  echo "解压完成"
fi

export PATH="$PGROOT/bin:$PATH"

# ---------------------------------------------------------------------------
say "2/6 初始化数据目录"
if [ -f "$PGDATA/PG_VERSION" ]; then
  echo "数据目录已初始化，跳过"
else
  PWFILE="$PG_BASE/.pgpass-init"
  printf '%s\n' "$PG_PASSWORD" > "$PWFILE"
  # --locale=C 避免中文 locale 引发 initdb 排序规则报错；编码用 UTF8 保证中文正常
  "$PGROOT/bin/initdb.exe" -D "$PGDATA" -U postgres \
    --encoding=UTF8 --locale=C -A scram-sha-256 --pwfile="$PWFILE" \
    || fail "initdb 失败"
  rm -f "$PWFILE"
  echo "初始化完成"
fi

# ---------------------------------------------------------------------------
say "3/6 启动数据库"
export PGPASSWORD="$PG_PASSWORD"
if "$PGROOT/bin/pg_isready.exe" -h 127.0.0.1 -p "$PG_PORT" >/dev/null 2>&1; then
  echo "端口 $PG_PORT 已在服务中，跳过启动"
else
  "$PGROOT/bin/pg_ctl.exe" -D "$PGDATA" -l "$PG_BASE/server.log" \
    -o "-p $PG_PORT -c listen_addresses=127.0.0.1" -w start \
    || { echo "启动失败，日志尾部："; tail -20 "$PG_BASE/server.log"; exit 1; }
fi

# ---------------------------------------------------------------------------
say "4/6 创建数据库 $DB_NAME"
if "$PGROOT/bin/psql.exe" -h 127.0.0.1 -p "$PG_PORT" -U postgres -d postgres \
     -tAc "select 1 from pg_database where datname='$DB_NAME'" | grep -q 1; then
  echo "数据库已存在，跳过"
else
  "$PGROOT/bin/psql.exe" -h 127.0.0.1 -p "$PG_PORT" -U postgres -d postgres \
    -c "CREATE DATABASE $DB_NAME ENCODING 'UTF8'" || fail "建库失败"
fi

# ---------------------------------------------------------------------------
say "5/6 导入迁移（按文件名顺序，全部 IF NOT EXISTS，可重复执行）"
FAILED=""
for f in $(ls migrations/*.sql 2>/dev/null | sort); do
  if "$PGROOT/bin/psql.exe" -h 127.0.0.1 -p "$PG_PORT" -U postgres -d "$DB_NAME" \
       -v ON_ERROR_STOP=1 -q -f "$f" >/dev/null 2>&1; then
    echo "  [OK]   $f"
  else
    echo "  [FAIL] $f"
    FAILED="$FAILED $f"
  fi
done
[ -z "$FAILED" ] || echo "注意：以下迁移失败，请逐个排查：$FAILED"

# ---------------------------------------------------------------------------
say "6/6 建一个本地管理员账号"
# 注：起步管理员已由 0001_init.sql 写入，这里只做幂等补齐（字段以模板 schema 为准）。
"$PGROOT/bin/psql.exe" -h 127.0.0.1 -p "$PG_PORT" -U postgres -d "$DB_NAME" -v ON_ERROR_STOP=1 -q <<'SQL' || echo "[warn] 建测试账号失败（可忽略，进系统后用管理界面新建即可）"
INSERT INTO dim_app_user (user_id, user_name, phone, active)
VALUES ('u_local_admin', '本地管理员', '13800138000', true)
ON CONFLICT (user_id) DO UPDATE SET phone = EXCLUDED.phone, user_name = EXCLUDED.user_name;

INSERT INTO dim_app_role (user_id, role)
VALUES ('u_local_admin', 'admin')
ON CONFLICT DO NOTHING;
SQL

cat <<EOF

════════════════════════════════════════════════════════
  就绪。把下面这行填进 .env 的 DATABASE_URL：

DATABASE_URL=postgres://postgres:${PG_PASSWORD}@127.0.0.1:${PG_PORT}/${DB_NAME}

  本地测试账号：手机号 13800138000 / 口令见 .env 的 LOGIN_PASSWORD

  常用命令：
    启动  $PGROOT/bin/pg_ctl.exe -D "$PGDATA" -l "$PG_BASE/server.log" -o "-p $PG_PORT -c listen_addresses=127.0.0.1" start
    停止  $PGROOT/bin/pg_ctl.exe -D "$PGDATA" stop
    状态  $PGROOT/bin/pg_ctl.exe -D "$PGDATA" status
    控制台 $PGROOT/bin/psql.exe -h 127.0.0.1 -U postgres -d $DB_NAME
════════════════════════════════════════════════════════
EOF
