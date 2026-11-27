#!/usr/bin/env bash
# 妙搭发布链路：质检 -> git push HEAD:sprint/default -> lark-cli 发正式版 -> 轮询
#
# 本模板把发布逻辑内联在这里，不依赖任何本机 skill 路径，换机器也能用。
# 前置条件：
#   1. 已安装并授权 lark-cli；
#   2. git remote origin 可用；
#   3. .release.json 里 appId 已替换成你自己的妙搭应用 ID。
#
#   bash scripts/release.sh --dry-run          # 只质检，不推送不发布
#   bash scripts/release.sh -r "这次改了什么"   # 质检 + 推送 + 发布
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

APP_ID="$(node -p "require('./.release.json').appId")"
BRANCH="$(node -p "require('./.release.json').branch || 'sprint/default'")"
REASON=""
DRY_RUN=0

while [ $# -gt 0 ]; do
  case "$1" in
    --dry-run) DRY_RUN=1; shift ;;
    -r|--reason) REASON="${2:-}"; shift 2 ;;
    *) echo "未知参数：$1"; exit 2 ;;
  esac
done

if [ "$APP_ID" = "REPLACE_WITH_YOUR_MIAODA_APP_ID" ]; then
  echo "请先把 .release.json 的 appId 换成你的妙搭应用 ID（lark-cli apps +list 可查，注意是 +list）。"
  exit 2
fi

# 1) 质检门禁（按你项目实际的门禁脚本调整）
echo "[1/4] 质检..."
node scripts/lint.js

if [ "$DRY_RUN" -eq 1 ]; then
  echo "dry-run：质检通过，不推送不发布。"
  exit 0
fi

[ -n "$REASON" ] || { echo "发版必须带 -r \"说明\""; exit 2; }

# 2) 推送到妙搭约定分支（妙搭只认 sprint/default，推 master/main 不生效）
echo "[2/4] 推送 HEAD -> origin/$BRANCH ..."
git push origin "HEAD:$BRANCH"

# 3) 创建正式版
echo "[3/4] 创建正式版..."
RELEASE_JSON="$(lark-cli apps +release-create --app-id "$APP_ID" --branch "$BRANCH" --apply-reason "$REASON" --format json)"
RELEASE_ID="$(printf '%s' "$RELEASE_JSON" | node -e "
let s='';process.stdin.on('data',d=>s+=d).on('end',()=>{
  try{const j=JSON.parse(s);console.log(j.releaseId||j.id||j.data?.releaseId||j.data?.id||'');}catch(e){console.error(s);process.exit(1);}
});")"
[ -n "$RELEASE_ID" ] || { echo "未拿到 releaseId，lark-cli 输出：$RELEASE_JSON"; exit 1; }

# 4) 轮询发布结果（release-create 与 release-get 的 app-id/release-id 都必填）
echo "[4/4] 轮询发布状态（releaseId=$RELEASE_ID）..."
for i in $(seq 1 30); do
  STATUS_JSON="$(lark-cli apps +release-get --app-id "$APP_ID" --release-id "$RELEASE_ID" --format json)"
  STATUS="$(printf '%s' "$STATUS_JSON" | node -e "
let s='';process.stdin.on('data',d=>s+=d).on('end',()=>{
  try{const j=JSON.parse(s);console.log(j.status||j.data?.status||'');}catch(e){console.log('');}
});")"
  echo "  第 $i 次：$STATUS"
  case "$STATUS" in
    *success*|*published*|*成功*) echo "发布完成。"; exit 0 ;;
    *fail*|*error*|*失败*) echo "发布失败。$STATUS_JSON"; exit 1 ;;
  esac
  sleep 5
done
echo "轮询超时，请到妙搭后台人工确认 releaseId=$RELEASE_ID"
exit 1
