#!/usr/bin/env bash
# ============================================================
# setup-domain-ssl.sh — 给「独立服务器部署包」配置域名 + HTTPS 证书
# ============================================================
# 适用：--target=server 打出来的独立版（裸机 Node / Docker），
#       用 nginx 反代到本机端口，Let's Encrypt 免费证书启用 HTTPS。
#
# 用法（在服务器上，root 或 sudo）：
#   sudo bash setup-domain-ssl.sh --domain work.example.com --port 3001 --email ops@example.com
#   sudo bash setup-domain-ssl.sh --domain work.example.com --port 3001 --dry-run   # 只体检不改动
#   sudo bash setup-domain-ssl.sh --domain work.example.com --force                 # 强制重签证书
#
# 设计原则：
#   - 只新增自己的 /etc/nginx/conf.d/<域名>.conf，不改 nginx.conf 主配置、不动已有站点。
#     服务器上可能已有别的 nginx 站点占着 80/443（如刀模助手），本脚本与之共存。
#   - 幂等：重复执行不会重复申请证书（除非 --force），也不会破坏现有配置。
#   - nginx / certbot 未装会自动安装（RHEL 系 + Debian 系通吃）。
#
# 前置条件（重要，脚本会逐条体检）：
#   1. 域名 A 记录已解析到本机公网 IP
#   2. 云安全组 / 防火墙放行 TCP 80 和 443
#   3. 应用已在本机 <port> 端口跑起来（默认 3000）
# ============================================================

set -euo pipefail

DOMAIN=""
PORT="3000"
EMAIL=""
DRY_RUN=0
FORCE=0
CERTBOT_WEBROOT="/var/www/certbot"

log()  { echo "[setup-ssl] $*"; }
warn() { echo "[setup-ssl][warn] $*" >&2; }
die()  { echo "[setup-ssl][ERROR] $*" >&2; exit 1; }

# ---------- 1. 参数解析 ----------
while [ $# -gt 0 ]; do
  case "$1" in
    --domain=*)  DOMAIN="${1#--domain=}" ;;
    --domain)    DOMAIN="${2:-}"; shift ;;
    --port=*)    PORT="${1#--port=}" ;;
    --port)      PORT="${2:-}"; shift ;;
    --email=*)   EMAIL="${1#--email=}" ;;
    --email)     EMAIL="${2:-}"; shift ;;
    --dry-run)   DRY_RUN=1 ;;
    --force)     FORCE=1 ;;
    -h|--help)   sed -n '2,30p' "$0"; exit 0 ;;
    *)           die "未知参数：$1" ;;
  esac
  shift
done

[ -n "$DOMAIN" ] || die "缺少 --domain，用法见 --help"
[ -z "$EMAIL" ] && EMAIL="admin@${DOMAIN}"

# 域名做文件名前先 sanitize，防路径穿越
SAFE_NAME="$(echo "$DOMAIN" | tr '[:upper:]' '[:lower:]' | sed 's/[^a-z0-9.-]/_/g')"
CONF="/etc/nginx/conf.d/${SAFE_NAME}.conf"

echo "============================================"
echo " 域名 + HTTPS 配置"
echo " 域名      : $DOMAIN"
echo " 反代端口  : 127.0.0.1:$PORT"
echo " 通知邮箱  : $EMAIL"
echo " nginx配置 : $CONF"
echo " 模式      : $([ $DRY_RUN -eq 1 ] && echo '体检(dry-run，不改动)' || echo '实际执行')"
echo "============================================"

# ---------- 2. 体检 ----------
log "[1/7] 体检前置条件"

[ "$(id -u)" -eq 0 ] || die "请用 root 或 sudo 执行"

case "$PORT" in
  ''|*[!0-9]*) die "--port 必须是数字" ;;
esac
[ "$PORT" -ge 1 ] && [ "$PORT" -le 65535 ] || die "--port 超出范围"

# 域名解析校验（多种方式兜底）
RESOLVED="$(getent ahosts "$DOMAIN" 2>/dev/null | awk 'NR==1{print $1}' || true)"
if [ -z "$RESOLVED" ] && command -v dig >/dev/null 2>&1; then
  RESOLVED="$(dig +short "$DOMAIN" A 2>/dev/null | grep -E '^[0-9.]+$' | head -1 || true)"
fi
if [ -z "$RESOLVED" ]; then
  warn "未能解析 $DOMAIN 的 A 记录；若域名还没解析到本机，证书会申请失败"
else
  log "  域名解析到：$RESOLVED"
fi

# 本机公网 IP（仅提示，不做强校验：可能有 CDN/代理）
PUB_IP=""
if command -v curl >/dev/null 2>&1; then
  PUB_IP="$(curl -fsS --max-time 5 https://ifconfig.me/ip 2>/dev/null || curl -fsS --max-time 5 http://169.254.169.254/latest/meta-data/public-ipv4 2>/dev/null || true)"
fi
[ -n "$PUB_IP" ] && log "  本机公网 IP：$PUB_IP（请确认与域名 A 记录一致）"

# 应用端口是否在听
if command -v ss >/dev/null 2>&1; then
  ss -ltn 2>/dev/null | grep -qE ":${PORT}[[:space:]]" && log "  端口 $PORT 正在监听" || warn "端口 $PORT 未见监听，证书配好后应用也要在跑"
fi

if [ $DRY_RUN -eq 1 ]; then
  log "体检完成（dry-run 未做任何改动）。确认无误后去掉 --dry-run 重试。"
  exit 0
fi

# ---------- 3. 安装 nginx ----------
log "[2/7] 确认 nginx"
if ! command -v nginx >/dev/null 2>&1; then
  log "  nginx 未安装，开始安装…"
  if command -v dnf >/dev/null 2>&1; then
    dnf install -y nginx
  elif command -v yum >/dev/null 2>&1; then
    yum install -y nginx
  elif command -v apt-get >/dev/null 2>&1; then
    apt-get update -qq && apt-get install -y nginx
  else
    die "未识别包管理器，请手动安装 nginx"
  fi
else
  log "  nginx 已安装"
fi
mkdir -p /etc/nginx/conf.d "$CERTBOT_WEBROOT"

# ---------- 4. 安装 certbot（webroot 方式，不装 nginx 插件，避免它改别人的配置）----------
log "[3/7] 确认 certbot"
if ! command -v certbot >/dev/null 2>&1; then
  log "  certbot 未安装，开始安装…"
  if command -v dnf >/dev/null 2>&1; then
    dnf install -y epel-release >/dev/null 2>&1 || true
    dnf install -y certbot
  elif command -v yum >/dev/null 2>&1; then
    yum install -y epel-release >/dev/null 2>&1 || true
    yum install -y certbot
  elif command -v apt-get >/dev/null 2>&1; then
    apt-get update -qq && apt-get install -y certbot
  else
    die "未识别包管理器，请手动安装 certbot（https://certbot.eff.org）"
  fi
else
  log "  certbot 已安装"
fi

# ---------- 5. 先写「仅 80 端口」的配置，让 ACME challenge 能过 ----------
log "[4/7] 写入 HTTP 校验配置（$CONF）"
write_conf_http_only() {
  cat > "$CONF" <<'NGINX'
# 由 setup-domain-ssl.sh 生成，域名：__DOMAIN__
server {
    listen 80;
    listen [::]:80;
    server_name __DOMAIN__;

    # ACME challenge：证书申请与自动续期走这里
    location ^~ /.well-known/acme-challenge/ {
        root __WEBROOT__;
        default_type "text/plain";
    }

    location / {
        return 301 https://$host$request_uri;
    }
}
NGINX
  sed -i "s|__DOMAIN__|$DOMAIN|g; s|__WEBROOT__|$CERTBOT_WEBROOT|g" "$CONF"
}
write_conf_http_only
nginx -t >/dev/null 2>&1 || die "nginx 配置校验失败，请检查 $CONF"
if systemctl is-active --quiet nginx 2>/dev/null; then
  systemctl reload nginx
else
  systemctl enable --now nginx >/dev/null 2>&1 || service nginx start
fi

# ---------- 6. 申请证书 ----------
log "[5/7] 申请 Let's Encrypt 证书"
CERT_DIR="/etc/letsencrypt/live/$DOMAIN"
if [ -f "$CERT_DIR/fullchain.pem" ] && [ $FORCE -eq 0 ]; then
  log "  证书已存在，跳过申请（要重签加 --force）"
else
  CERTBOT_ARGS=(certonly --webroot -w "$CERTBOT_WEBROOT" -d "$DOMAIN"
                --email "$EMAIL" --agree-tos --no-eff-email --non-interactive)
  [ $FORCE -eq 1 ] && CERTBOT_ARGS+=(--force-renewal)
  # 续期时自动 reload nginx（certbot 会把 hook 记进续期配置）
  CERTBOT_ARGS+=(--deploy-hook "systemctl reload nginx >/dev/null 2>&1 || service nginx reload")
  certbot "${CERTBOT_ARGS[@]}" || die "证书申请失败。常见原因：域名未解析到本机、80 端口未放行、该域名申请次数超限。"
fi
[ -f "$CERT_DIR/fullchain.pem" ] || die "证书文件不存在：$CERT_DIR/fullchain.pem"

# ---------- 7. 写完整 HTTPS 反代配置 ----------
log "[6/7] 写入 HTTPS 反代配置"
cat > "$CONF" <<'NGINX'
# 由 setup-domain-ssl.sh 生成，域名：__DOMAIN__
server {
    listen 80;
    listen [::]:80;
    server_name __DOMAIN__;

    location ^~ /.well-known/acme-challenge/ {
        root __WEBROOT__;
        default_type "text/plain";
    }
    location / {
        return 301 https://$host$request_uri;
    }
}

server {
    listen 443 ssl;
    listen [::]:443 ssl;
    server_name __DOMAIN__;

    ssl_certificate     /etc/letsencrypt/live/__DOMAIN__/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/__DOMAIN__/privkey.pem;
    ssl_protocols       TLSv1.2 TLSv1.3;
    ssl_session_cache   shared:SSL:10m;

    client_max_body_size 20m;

    location / {
        proxy_pass http://127.0.0.1:__PORT__;
        proxy_set_header Host              $host;
        proxy_set_header X-Real-IP         $remote_addr;
        proxy_set_header X-Forwarded-For   $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_http_version 1.1;
        proxy_set_header Upgrade           $http_upgrade;
        proxy_set_header Connection        "upgrade";
    }
}
NGINX
sed -i "s|__DOMAIN__|$DOMAIN|g; s|__WEBROOT__|$CERTBOT_WEBROOT|g; s|__PORT__|$PORT|g" "$CONF"

nginx -t || die "nginx 配置校验失败，未 reload，请检查 $CONF"
systemctl reload nginx 2>/dev/null || service nginx reload

# ---------- 8. 自动续期 + 验收 ----------
log "[7/7] 确认自动续期并验收"
if systemctl list-timers 2>/dev/null | grep -qi certbot; then
  log "  certbot systemd timer 已启用（每天自动检查续期）"
elif crontab -l 2>/dev/null | grep -q certbot; then
  log "  certbot 续期 cron 已存在"
else
  # 兜底：每周一凌晨 3 点续期 + reload；证书颁发时记录的 hook 也会生效
  ( crontab -l 2>/dev/null; echo "0 3 * * 1 /usr/bin/certbot renew --quiet --webroot -w $CERTBOT_WEBROOT && systemctl reload nginx" ) | crontab - 2>/dev/null || true
  log "  已写入每周续期 cron"
fi

sleep 1
HTTP_CODE="$(curl -fsS -o /dev/null -w '%{http_code}' --max-time 10 "https://$DOMAIN" 2>/dev/null || echo '000')"
log "  https://$DOMAIN 返回 HTTP $HTTP_CODE"
echo "============================================"
echo " 完成：$DOMAIN -> 127.0.0.1:$PORT，HTTPS 已启用"
echo " 配置文件：$CONF"
echo " 证书目录：$CERT_DIR"
echo " 后续：确认云安全组已放行 80/443；证书到期前会自动续期"
echo "============================================"
