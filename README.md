# dual-deploy-fullstack-template

**一份业务代码，两套发布形态。**

- `--target=miaoda`：发布到飞书妙搭 aPaaS（平台托管身份、数据库、定时任务）
- `--target=server`：打成普通 Node 服务器部署包（自带数据库、登录、定时），Docker / 裸机都能跑

业务代码（controller + SQL + 前端页面）只有一份，跟平台耦合的 5 处全部收进适配层，用一个开关 `DEPLOY_MODE` 区分。默认走妙搭，独立运行时显式设置 `DEPLOY_MODE=server`。

本模板从 FDE 周报项目的双发布骨架演进而来，包含登录、权限与系统管理工作台，可作为后续业务项目的起点。

> **刚 clone 下来，先走这条线**
>
> 1. `npm install`
> 2. 跑**独立模式**（第一节 1.1）——不依赖妙搭，起个本地 Postgres 就能看到登录页和工作台，约 10 分钟
> 3. 要发到妙搭，再按第二节 2.1 配你自己的 appId 和授权
> 4. 日常发版用 `npm run deploy`（第二节 2.2），打包前先看 2.3 的注意事项
>
> 先跑通独立模式再接妙搭，是因为独立模式的问题都在你本机、好排查；妙搭的问题在平台上，两眼一抹黑。

---

## 〇、模板包含什么

工作台以 React、Semi Design、NestJS 和 PostgreSQL 实现，功能布局参考若依。clone 下来就是一个能登录、能管人、能配权限的完整后台骨架，业务模块往里加即可。

| 模块 | 当前能力 | 改动入口 |
|---|---|---|
| 布局与导航 | 紧凑页头和表格、可折叠侧栏、桌面多页签、`Ctrl+K` 菜单搜索、窄屏布局 | `client/src/layouts/AppShell.tsx`、`client/src/components/workspace-navigation.tsx`、`client/src/workspace-admin.css` |
| 登录与工作台 | 响应式品牌登录页，统计、部门人数分布、最近用户和按权限显示的快捷入口 | `client/src/pages/LoginPage.tsx`、`client/src/pages/HomePage.tsx`、`client/src/lib/brand.ts` |
| 用户与部门 | 用户增删改查、启停、重置密码、分配角色与岗位，按部门、状态和岗位筛选。部门支持多级树和上下级维护 | `client/src/pages/UsersPage.tsx`、`client/src/pages/OrgsPage.tsx` |
| 角色与菜单 | 配置菜单访问权限、公告操作权限与数据范围。已注册页面菜单可改名、分组、排序、隐藏，并可按角色预览；支持新增**外链菜单**（指向外部 URL，新窗口打开） | `client/src/pages/RolesPage.tsx`、`client/src/pages/MenusPage.tsx`、`shared/workspace-access.ts` |
| 外观主题 | 顶栏调色板入口：7 套主题色（紫/蓝/青/绿/橙/玫红/灰）+ 明暗模式（浅色/深色/跟随系统），选择持久化到 localStorage。主色一处定义、其余由 `color-mix` 派生 | `client/src/lib/theme.ts`、`client/src/components/workspace-appearance.tsx`、`client/src/workspace.css` |
| 岗位、字典与参数 | 岗位维护及用户关联、字典类型及选项维护、参数键值维护 | `client/src/pages/CatalogPage.tsx`、`server/modules/admin/workspace-system.service.ts` |
| 通知公告 | 创建和编辑草稿、发布、删除。只有具备公告操作权限的账号可以看到草稿 | `client/src/pages/NoticesPage.tsx` |
| 日志 | 查询管理接口的写操作记录和独立模式登录记录，支持搜索和分页 | `client/src/pages/AuditPage.tsx`、`server/common/workspace-audit.ts` |

权限由后端负责校验。工作台、用户和部门的读取接口按对应菜单及数据范围授权，范围包括全部数据、本部门及下级、本部门和仅本人。多个角色的菜单权限合并，同一菜单采用其中最宽的数据范围。菜单显隐只控制导航展示。系统管理写操作需要管理员权限，公告写操作也可通过 `notices:write` 授权。

独立模式会实时校验账户状态和角色。有独立密码时校验 scrypt 哈希，否则使用本地配置的 `LOGIN_PASSWORD`。妙搭模式通过平台读取身份。

| 接口 | 用途 |
|---|---|
| `GET /api/admin/session` | 当前账号、有效权限和导航配置 |
| `GET/POST /api/admin/roles` | 角色列表 / 新建角色 |
| `PATCH/DELETE /api/admin/roles/:key` | 更新角色菜单、操作权限及数据范围 / 删除未分配角色 |
| `GET /api/admin/overview`、`GET /api/admin/org-distribution` | 工作台统计与部门人数分布 |
| `GET/POST /api/admin/users` | 用户列表 / 新建 |
| `GET/PATCH/DELETE /api/admin/users/:id` | 用户详情 / 更新 / 删除 |
| `PATCH /api/admin/users/:id/active`、`PATCH /api/admin/users/:id/password` | 启停 / 重置密码 |
| `GET/POST /api/admin/orgs`、`PATCH/DELETE /api/admin/orgs/:id` | 部门树与部门维护 |
| `GET /api/admin/system/navigation`、`PATCH /api/admin/system/navigation/:key` | 读取和编辑导航配置 |
| `/api/admin/system/catalog/:kind`、`/api/admin/system/dictionary/:dictionary/items` | 岗位、字典、参数及字典选项维护 |
| `/api/admin/system/notices` | 公告维护及读取 |
| `GET /api/admin/system/audit/:kind` | 操作日志与登录日志查询 |

### 最近一次本地验证

- **2026-11-20**，Windows 工作区 `C:\jobCode\dual-deploy-fullstack-template`。前后端 TypeScript 检查、NestJS 构建和 standalone Vite 构建通过。本地 PostgreSQL 已应用 `0004_workspace_system.sql`、`0005_workspace_menu_link.sql`。
- 已确认 [本地预览](http://127.0.0.1:3101/) 提供最新前端构建，使用管理员完成登录并读取 11 个菜单。工作台、用户、角色、部门、导航配置、岗位、字典、参数、公告及两类日志的读取接口均返回应用数据。
- **同批新增并实测**：外观主题（7 套配色 + 浅/深/跟随系统切换，产物含 `data-accent`/`data-theme`/`color-mix` 规则）、菜单管理「新增外链菜单」（增 / 改 / 删、session 带出外链、内置菜单禁删禁挂外链两道防护均返回 400）。
- 接手后优先验证此次新增模块的页面写入流程、不同角色的数据范围，以及妙搭侧的身份映射与部署联调。最新改版的桌面和窄屏逐页走查也列在后续计划中。

---

## 一、快速开始

```bash
npm install          # 首次安装依赖（package-lock.json 已锁版本）
npm run type:check   # 类型检查（前后端都过一遍，起步应为全绿）
npm run dev          # 本地开发（妙搭开发态）
```

起步要改 3 个地方：

1. `.release.json` 的 `appId` → 换成你的妙搭应用 ID（`lark-cli apps +list` 可查，注意是 `+list` 不是 `list`）
2. `migrations/` → 按文件名执行现有迁移，从 `0005_xxx.sql` 开始追加业务迁移
3. `server/app.module.ts` 的 `business-modules` 区块 → 注册你的业务模块（**不注册的话接口会被前端兜底路由接走**，见第六节第 10 条）

### 1.1 本地跑独立模式（不依赖妙搭平台）

已实测可跑通。前置：Node ≥ 20.6 + 一个本地 PostgreSQL。

```bash
# 1) 类型检查 + 构建
npm run type:check
npx nest build                                          # 服务端
MIAODA_BUILD_TARGET=standalone npx vite build --config vite.config.ts   # 前端（Git Bash 下）

# 2) 建库 + 按顺序应用迁移
psql -U postgres -c "CREATE DATABASE myapp_dev"
psql -U postgres -d myapp_dev -v ON_ERROR_STOP=1 -f migrations/0001_init.sql
psql -U postgres -d myapp_dev -v ON_ERROR_STOP=1 -f migrations/0002_admin.sql
psql -U postgres -d myapp_dev -v ON_ERROR_STOP=1 -f migrations/0003_workspace_roles.sql
psql -U postgres -d myapp_dev -v ON_ERROR_STOP=1 -f migrations/0004_workspace_system.sql
psql -U postgres -d myapp_dev -v ON_ERROR_STOP=1 -f migrations/0005_workspace_menu_link.sql

# 3) 写 .env（见下方最小示例）

# 4) 启动 —— 必须用 --env-file，裸 node 不读 .env
node --env-file=.env dist/server/main.js
```

已应用 `0003_workspace_roles.sql` 的实例，先执行 `0004_workspace_system.sql` 再启动新版。更早的实例按文件名顺序补齐未应用的迁移。`0004` 添加角色数据范围与操作权限、菜单配置、岗位关系、字典、参数、公告和日志表；`0005` 给菜单表加 `menu_url` 列以支持外链菜单。妙搭环境通过现有结构迁移流程应用对应变更。

`.env` 最小示例：

```ini
DEPLOY_MODE=server
DATABASE_URL=postgres://postgres:postgres@127.0.0.1:5432/myapp_dev
SERVER_HOST=127.0.0.1
SERVER_PORT=3100
JWT_SECRET=change_me_to_random
LOGIN_PASSWORD=change_me
PASSWORD_MODE=fixed
```

起步管理员在 `migrations/0001_init.sql` 里预置：`13800138000`，口令取 `.env` 的 `LOGIN_PASSWORD`。启动后访问 `http://127.0.0.1:3100`（端口由 `SERVER_PORT` 决定）：**首页 200 + 该账号登录拿到 JWT，即为本地跑通**。

### Windows PowerShell 预览

如果你在 Windows 上想用 `.local-verify.env` 这种方式做本地预览（**这个文件是本地私有的，仓库里没有**，`.gitignore` 已用 `*.env` 排除），注意里面存的是连接串和口令，不要提交、也不要随交接材料分发。用自己的配置就按上一节写 `.env`。

```powershell
npm run type:check
$env:NODE_ENV = 'production'
npx nest build
$env:MIAODA_BUILD_TARGET = 'standalone'
npx vite build --config vite.config.ts --emptyOutDir false

$env:SERVER_HOST = '127.0.0.1'
$env:SERVER_PORT = '3101'
node --env-file=.local-verify.env dist/server/main.js
```

初始管理员为 `13800138000`，使用本地配置中已有的口令。若预览已运行，更新构建后重启该项目的服务，再刷新 [工作台](http://127.0.0.1:3101/)。

---

## 二、双发布怎么用

### 2.1 先接线：配置你自己的飞书妙搭

先说清一件事：**这个模板里没有任何写死的妙搭密钥**。`.release.json` 里的 `appId` 是占位符 `REPLACE_WITH_YOUR_MIAODA_APP_ID`，代码里也没有 `app_secret` 之类的东西。

所谓"配置妙搭 KEY"，实际只有三样东西要落地：**appId、本机 lark-cli 的授权、平台侧环境变量**。

#### ① 确认 lark-cli 已装并授权

妙搭的发版、建库、环境变量全靠在命令行里调 `lark-cli`。先确认它可用：

```bash
lark-cli --version      # 没装的话按飞书妙搭开发者文档装一个
lark-cli auth status    # 看是否已登录
```

没登录就跑 `lark-cli auth login`，它会走设备码流程（终端给一个码，浏览器里确认一下）。

登录后 `lark-cli auth status` 能看到 `appId`（这是 **lark-cli 自己的应用 ID**，不是你的业务应用 ID，别搞混）。

#### ② 拿到你的业务 appId

```bash
# 列出你账号能看到的妙搭应用，找 app_id 字段
lark-cli apps +list

# 没有现成的就新建一个全栈应用
lark-cli apps +create --name "我的应用" --app-type full_stack --description "一句话描述"
```

> `--app-type` 选 `full_stack`（前后端一体）。模板是 NestJS + React，选 `html` 或 `frontend` 都跑不了后端。
> 命令是 `+list` 不是 `list`，写错了会报 `unknown subcommand`。

#### ③ 写进 `.release.json`

```json
{
  "platform": "miaoda",
  "appId": "app_你的应用ID",
  "branch": "sprint/default",
  "bundle": "dist/client"
}
```

`branch` **必须是 `sprint/default`**——妙搭只认这个分支，推 master / main 线上不会动。这是最容易踩的坑。

#### ④ 把 git remote 指到你的妙搭仓库

发版链路里 `release.sh` 会执行 `git push origin HEAD:sprint/default`，所以 `origin` 必须指向你的妙搭应用仓库。

```bash
# 给指定应用初始化 git 凭据（URL 级的 helper，不影响别的仓库）
lark-cli apps +git-credential-init --app-id app_你的应用ID
lark-cli apps +git-credential-list          # 确认已配置，会带出仓库地址

git remote -v                               # 确认 origin 指向该地址
```

想直接从零拉一份应用骨架，用 `lark-cli apps +init --app-id app_xxx --dir ./myapp`。

#### ⑤ 平台侧环境变量（按需）

妙搭模式的身份和数据库由平台注入，**不需要**配 `DATABASE_URL`、`JWT_SECRET`、`LOGIN_PASSWORD`——这三个是独立模式才用的。

只有你自己的业务变量要往平台上放：

```bash
lark-cli apps +env-list --app-id app_xxx                        # 查看当前变量
lark-cli apps +env-set  --app-id app_xxx --key FOO --value bar  # 设置（默认 dev 环境）
lark-cli apps +env-set  --app-id app_xxx --environment online \
          --key FOO --value bar --yes                           # 发到线上环境，需 --yes
lark-cli apps +env-pull --app-id app_xxx                        # 拉到本地 .env.local 供开发用
```

> 线上库**禁 DDL**：建表改表只能在 dev 环境做，再 `lark-cli apps +db-env-diff` 预览、`+db-env-migrate` 发布。种子数据不会跟着迁移，要单独用 DML 插。

---

### 2.2 发布命令

一个命令切两套，全程参数式，不需要交互式菜单（AI / 运维都能直接调）：

```bash
# 发飞书妙搭正式版（最常用；质检 → push → lark-cli 发版 → 轮询）
npm run deploy -- --target=miaoda --reason="改了什么"

# 只做质检，不推送不发布
npm run deploy -- --target=miaoda --dry-run

# 打普通服务器部署包到 release/server/
npm run deploy -- --target=server

# 看完整参数
npm run deploy -- --help
```

两条链路分别做什么：

| 目标 | 链路 | 产物 |
|---|---|---|
| miaoda | `deploy.js` → `release.sh`（质检 → `git push origin HEAD:sprint/default` → `lark-cli apps +release-create` → `+release-get` 轮询） | 妙搭线上正式版 |
| server | `deploy.js` → `build-standalone.sh`（精简构建 → 组装 dist → 生成 Dockerfile / docker-compose / .env.example / start.sh） | `release/server/` 独立包 |

**只 push 不发布 = 线上永远不变。** 这是本项目踩过最多的坑：`git push` 成功只说明代码进了仓库，必须等 `+release-create` 返回 releaseId、`+release-get` 轮询到发布成功，线上才真的换了。

---

### 2.3 打包注意事项

两个目标各有各的雷，动手前扫一眼。

#### 发妙搭（`--target=miaoda`）

| 注意 | 说明 |
|---|---|
| 分支只能是 `sprint/default` | 推 main / master 不会生效，且不会报错，静默失败 |
| `--reason` 必填 | 不带会被拦下；这个值会写进发布记录的 apply-reason |
| 质检不过会阻断 | 质检脚本按你项目实际的门禁调整（`scripts/release.sh` 里第 1 步）；应急可用 `--skip-gate` |
| 线上禁 DDL | 表结构变更走 dev → `+db-env-diff` → `+db-env-migrate`，不要指望启动时自动建表 |
| 前端 env 白名单 | 只能用 `MIAODA_BUILD_TARGET`，自造 `VITE_*` 会被编译成 `{}.XXX`，运行时直接崩 |

#### 打独立包（`--target=server`）

| 注意 | 说明 |
|---|---|
| 依赖必须显式声明 | 新增第三方库要写进 `package.json` 的 `dependencies`。只靠传递依赖的话，独立包 `npm install` 后会 module not found（`postgres`、`jsonwebtoken` 就是这么踩过的） |
| 构建产物路径 | 精简构建后入口 HTML 在 `dist/client/client/index.html`（多套一层 `client/`），静态目录别指到 `dist/client` 根 |
| Windows 下别直接 `npm run build:*` | 那两条脚本是 Unix 写法 `NODE_ENV=production xxx`，cmd 不认。用 Git Bash，或先 `export NODE_ENV=production` 再跑 `npx nest build` / `npx vite build` |
| 裸 node 不读 `.env` | 必须 `node --env-file=.env dist/server/main.js`（Node ≥ 20.6），或者用包里的 `start.sh`。直接 `node dist/server/main.js` 会缺配置起不来 |
| `.env` 不要入库 | 本地验证用的 `.local-verify.env`、部署用的 `release/server/.env` 都已在 `.gitignore` 里，别手动 `git add -f` |
| 迁移要手动跑 | 模板不自带自动迁移器，部署包里 `migrations/*.sql` 按文件名顺序执行；全部幂等，重复跑安全 |
| 密钥必须换 | `JWT_SECRET`、`LOGIN_PASSWORD`、`POSTGRES_PASSWORD` 上生产前不能还是 `change_me` |

---

## 三、5 处适配层（核心设计）

业务代码只认这些"平台无关"的接口，两套形态各自实现：

| 耦合点 | 妙搭模式（默认） | 独立服务器模式 |
|---|---|---|
| 启动引导 `server/main.ts` | `configureApp()` 平台全包 | 标准 NestJS 装配 + 静态目录托管 |
| 数据库注入 | `PlatformModule` 注入 `DRIZZLE_DATABASE` | `StandaloneDatabaseModule` 用 drizzle + postgres 造同名 token |
| 身份 `req.userContext` | 平台网关注入 | `StandaloneAuthModule`：手机号 + 统一口令 → JWT → 中间件塞回 req |
| 前端请求层 | `axiosForBackend`（平台请求器） | 普通 axios + Bearer token（`client/src/api/http.ts`） |
| 定时任务 | 平台 `@Automation` | 内置 `setInterval` + 5 段 cron（示例 `standalone-cron.example.ts`） |

判定开关只有一处：`server/common/deploy-mode.ts`

```ts
// 非 server 即 miaoda —— 保证线上零影响
IS_SERVER = process.env.DEPLOY_MODE === 'server'
```

前端用平台白名单变量 `MIAODA_BUILD_TARGET=standalone` 编译期切换。

> ⚠️ **不要用自造的 `VITE_DEPLOY_MODE`**：平台 preset 的 define 是白名单制，未列入的变量会被替换成 `{}.XXX`，运行时直接崩。

---

## 四、能换别的 UI 组件库吗？

**结论：能换，而且不用动双发布相关的任何代码。** 分清两层看：

### 4.1 换组件库（如 Semi Design → Ant Design / Arco）—— 改动集中在 UI 层

当前工作台使用 **Semi Design**。`client/src/components/ui/` 保留模板原有的 shadcn/ui 组件。Semi 组件从 `@douyinfe/semi-ui/lib/es/<组件>` 按需引入，DatePicker 的构建兼容细节见第六节。

- **替换入口**：从页面、布局和共享业务组件的实际引用入手，核对主题、表单控件和弹层行为
- **不用动的部分**：`index.tsx`（挂载入口）、`api/http.ts`（请求层）、`deploy-mode.ts`、5 处适配层 —— 这些和 UI 库无关
- **要留意的兼容点**：
  - Tailwind 的 preset 来自 `@lark-apaas/fullstack-presets`，antd 自带样式体系，两者可能冲突；换 antd 时建议保留 toolkit 的 `index.css`（含平台基础样式），把 antd 的 `ConfigProvider` 包在最外层
  - `lib/utils.ts` 的 `cn()` 是 Tailwind 类名合并，antd 用不上可保留无妨
  - `components.json` 是 shadcn CLI 配置，换库后可删
  - 平台耦合只在 4 处（`index.tsx` 的 `AppContainer`/`ErrorRender`、`http.ts` 的 `axiosForBackend`），都在框架层，**不在 UI 组件里**，所以换组件库不会碰到它们

### 4.2 换前端框架（React → Vue）—— 不建议在妙搭上做

平台的 `@lark-apaas/coding-preset-vite-react`、`client-toolkit`、`fullstack-presets` 都是 **React 体系**，脚手架和组件工具链深度绑定 React。换成 Vue 意味着放弃平台的免登容器、请求器、错误边界等能力，等于自起炉灶，投入产出比很低。

- 独立服务器形态下可以换（不受平台约束），但那就和妙搭形态变成两套前端代码了，违背"一份代码"的初衷
- **务实做法**：保留 React，只换组件库；如果确实要 Vue，建议单独立项，不要在这个双发布模板上改

### 4.3 一句话决策

| 你想换什么 | 建议 |
|---|---|
| 组件库（按钮、表格、弹窗长什么样） | ✅ 直接换，改 UI 层，双发布代码零改动 |
| 主题配色 / 设计 token | 管理页优先看 `semi-theme.css`、`workspace-admin.css` 和 `workspace-access.css` |
| 前端框架（React → Vue） | ❌ 妙搭上不建议；独立版可行但会分裂代码库 |

---

## 五、独立服务器部署（server 形态）

### 5.1 打包含什么

`release/server/` 里有：`dist/`（前后端产物）、`Dockerfile`、`docker-compose.yml`、`.env.example`、`start.sh`、`package.json`、`migrations/`（全部 SQL 迁移，按文件名顺序执行）、`scripts/setup-domain-ssl.sh`（配域名 + HTTPS，见 5.4）。

### 5.2 启动

```bash
cd release/server
cp .env.example .env       # 必改：JWT_SECRET、LOGIN_PASSWORD、POSTGRES_PASSWORD

# ① 建库初始化（首次部署必做，否则登录表都没有）：按文件名顺序灌迁移
#    Docker：docker compose up -d db 起好库后执行
docker compose exec -T db psql -U appuser -d app_db < migrations/0001_init.sql
#    （0002~0005 依次同理；迁移均为幂等，重复执行安全）
#    裸机：psql -U <user> -d <db> -v ON_ERROR_STOP=1 -f migrations/000N_xxx.sql

# ② 起应用
docker compose up -d       # 或裸机：bash start.sh（需 Node ≥ 20.6，会读 .env）
```

登录：名册里的手机号 + `.env` 的 `LOGIN_PASSWORD`。默认管理员 `13800138000`。

> 迁移是手动执行的（模板不自带自动迁移器），全部幂等（`IF NOT EXISTS` / `ON CONFLICT DO NOTHING`），重复跑不会报错。生产变更建议先备份再按需执行新迁移。

本机没有 Docker / Postgres 时，可用 `bash scripts/init-local-pg.sh`（免安装版 PG）和 `bash scripts/local-up.sh` 一条命令起库 + 起服务。

### 5.3 上线前必做

1. **替换所有测试密钥**：`JWT_SECRET`、`LOGIN_PASSWORD`、`POSTGRES_PASSWORD` 不能用 `change-me`
2. **导入真实人员名册**：默认只有管理员一条，按你的业务模块批量导入
3. **跑一遍迁移**：包里 `migrations/*.sql` 按文件名顺序执行（0001→0005，幂等可重复）
4. **验收接口**：登录拿 JWT、带 token 访问受保护接口、业务 CRUD 读库正常

### 5.4 配置域名 + HTTPS（`scripts/setup-domain-ssl.sh`）

应用默认裸端口跑（如 `3001`），对外要挂域名 + 免费 HTTPS 证书，用这个脚本一条命令搞定。部署包里已自带（`release/server/scripts/setup-domain-ssl.sh`）。

```bash
# 在服务器上（root / sudo），域名 A 记录先解析到本机、安全组放行 80/443
sudo bash scripts/setup-domain-ssl.sh --domain work.example.com --port 3001 --email ops@example.com

# 先体检不改动（查域名解析、公网 IP、端口监听）
sudo bash scripts/setup-domain-ssl.sh --domain work.example.com --port 3001 --dry-run

# 证书已存在时强制重签
sudo bash scripts/setup-domain-ssl.sh --domain work.example.com --force
```

脚本做什么：自动装 nginx + certbot（RHEL/Debian 通吃）→ 生成独立配置 `/etc/nginx/conf.d/<域名>.conf`（HTTP 跳转 HTTPS + 反代到 `127.0.0.1:<port>`）→ Let's Encrypt webroot 方式申请证书 → 配自动续期（systemd timer 或 cron）→ curl 验收返回码。

关键设计：

- **不碰已有站点**：只在 `conf.d/` 新增以域名命名的独立文件，不改 `nginx.conf` 主配置。服务器上已有别的 nginx 站点（如占着 3000 的刀模助手）可共存。
- **幂等**：重复跑不会重复申请证书（除非 `--force`），不会破坏现有配置。
- **国内可用**：走 webroot 校验，不依赖 certbot 的 nginx 插件去改别人配置；续期 hook 自动 reload nginx。

国内服务器注意：Let's Encrypt 校验需域名已备案解析、80 端口可从公网访问；若申请失败先看 `--dry-run` 输出（域名是否解析到本机、端口是否放行）。证书到期前会自动续期，一般无需手动干预。

---

## 六、注意事项 / 踩坑速查

1. **妙搭分支**：只认 `sprint/default`，推 master/main 线上不动。
2. **前端环境变量白名单**：只能用 `MIAODA_BUILD_TARGET`，自造 `VITE_*` 会编译成 `{}.XXX` 运行时崩。
3. **Windows 下构建脚本会踩坑**：`package.json` 的 `build:server` / `build:client` 沿用了 Unix 写法 `NODE_ENV=production xxx`，Windows cmd 直接 `npm run build:*` 会失败。改用 Git Bash 执行，或手动 `export NODE_ENV=production` 后跑 `npx nest build` / `npx vite build`（前端再加 `MIAODA_BUILD_TARGET=standalone`）。
4. **构建产物路径**：精简构建后入口 HTML 在 `dist/client/client/index.html`（多套一层 client/），静态目录要指对。
5. **独立包依赖**：新加的第三方库要写进 `package.json` 的 `dependencies`（不能只靠传递依赖），否则独立包 `npm install` 后 module not found。
6. **裸 node 不读 .env**：无论本地还是服务器，直接 `node dist/server/main.js` 都不会加载 `.env`——只有 `start.sh` 的 `--env-file=.env` 会。本地调试要么用 `node --env-file=.env dist/server/main.js`（Node ≥ 20.6），要么把变量显式传给进程，否则 `DATABASE_URL` 等配置为空、启动即报缺配置。
7. **线上禁 DDL**：妙搭线上环境禁止建表改表，表结构变更要走 dev → diff → migrate；种子数据要单独 DML 插。
8. **服务自启**：本环境（非管理员）无法注册 Windows 服务/计划任务，本机开发用 `local-up.sh` 按需启动即可。
9. **密钥不入库**：所有密钥走 `.env`，`.gitignore` 已排除，不要提交。
10. **业务模块要手动注册**：`server/app.module.ts` 的业务模块区块默认是注释状态。不取消注释注册的话，示例 hello 模块的 `/api/hello` 会被前端兜底路由（ViewModule）接走，**返回的是前端 HTML 而不是 JSON**——这不是故障，是没注册模块。加自己的业务模块时记得取消注释并 import。
11. **Semi Design 必须从子路径按需引入**：写 `import Button from '@douyinfe/semi-ui/lib/es/button'`；不要写 `import { Button } from '@douyinfe/semi-ui'`——主入口会 re-export 全部组件，其中 DatePicker 内部用 date-fns v3 的深层路径（`date-fns/format/index.js`），与模板的 date-fns v4 exports 冲突，Vite 构建直接失败（已实测）。图标 `@douyinfe/semi-icons` 无此问题，可整体引入。
12. **SWC 构建下自定义 Guard 要显式 @Inject**：`nest build` 走 SWC，不生成设计期元数据，`constructor(private readonly reflector: Reflector)` 注入的是 undefined，调用时 500。必须写 `@Inject(Reflector)`。同样注意所有 controller 的 async 方法要 `await service.xxx()`，直接 `return { data: this.svc.xxx() }` 会把 Promise 序列化成 `{}`。
13. **迁移脚本用 `sql.append` 拼动态条件**：drizzle 的 `sql` 模板里不能写裸标识符当参数（如 `${kw} IS NULL OR kw IS NULL` 里的 `kw` 会被当成不存在的列）。可选条件用 `const where = sql\`1=1\`; if (kw) where.append(sql\` AND col ILIKE ${'%'+kw+'%'} \`)`。

---

## 七、目录速查

```
├── scripts/
│   ├── deploy.js              统一发布入口（--target=miaoda|server）
│   ├── release.sh             妙搭发布链路（质检→push→发版→轮询）
│   ├── build-standalone.sh    独立包构建（域名脚本随包带上）
│   ├── setup-domain-ssl.sh    配域名 + Let's Encrypt HTTPS（服务器上跑，见 5.4）
│   ├── init-local-pg.sh       本机免安装 PostgreSQL
│   └── local-up.sh            一键起库+起服务
├── server/
│   ├── main.ts                启动引导（按 DEPLOY_MODE 分支）
│   ├── app.module.ts          基础设施 + 业务模块注册（在此加你的模块）
│   ├── modules/admin/         ★ 用户、角色、部门、数据范围和系统管理接口
│   └── common/
│       ├── deploy-mode.ts     模式判定（单一真相源）
│       ├── standalone-database.module.ts
│       ├── standalone-auth.module.ts  登录/实时身份校验
│       ├── auth-context.ts    双模式身份读取
│       ├── roles.guard.ts     通用角色守卫与请求身份装饰器
│       ├── workspace-audit.ts 写操作和登录日志
│       ├── password.ts        scrypt 密码哈希
│       └── filters/           全局异常过滤
├── client/src/
│   ├── index.tsx              挂载入口（Semi React19 适配器 + ConfigProvider + 登录门禁）
│   ├── app.tsx                路由骨架（加业务页在这里加 Route）
│   ├── semi-theme.css         ★ Semi Design 主题适配层
│   ├── workspace.css          ★ 主题 token（配色/明暗）+ 基础样式
│   ├── lib/theme.ts           ★ 主题控制（配色/明暗/跟随系统/持久化）
│   ├── components/workspace-appearance.tsx  ★ 顶栏外观切换器
│   ├── lib/brand.ts           ★ 系统名/标语/特性点集中配置
│   ├── layouts/AppShell.tsx   ★ 工作台布局与按权限导航
│   ├── workspace-admin.css    ★ 紧凑后台布局与组件样式
│   ├── pages/                 登录、工作台以及各管理页面
│   ├── api/http.ts            请求层（两套形态切换点）
│   ├── api/admin.ts           用户、部门、角色与工作台统计请求
│   ├── api/workspace-system.ts 菜单、岗位、字典、参数、公告与日志请求
│   └── components/ui/         shadcn 组件（保留备用，主界面已用 Semi）
├── shared/                    菜单、权限、数据范围与系统模块类型
├── migrations/                SQL 迁移（0001–0004，按序执行）
└── .release.json              妙搭 appId / 分支配置（起步必改）
```

---

## 八、后续开发计划（Roadmap）

> 目标：服务 FDE 交付流程——快速起业务项目 → 妙搭发体验版收反馈 → 同一份业务部署到客户服务器。
> 以下为待实现清单，当前代码尚未全部具备。按优先级推进，每完成一项都验证两种部署形态及已有项目的兼容性。

### P0：人员、角色与权限 ✅ 已完成

- [x] 人员管理（查看/新增/编辑/启停，手机号登录）+ 角色分配，admin / user 起步角色可扩展
- [x] `WorkspaceAccessGuard` 区分未登录与无权限，校验菜单与公告操作权限。统计、用户和部门查询应用角色数据范围
- [x] 实时身份校验：每次带 token 请求查库确认 `active` 并刷最新角色，停用账号旧 token 立即 401
- [x] 独立密码 scrypt 哈希 + 管理员重置；无独立密码的账号回退 `.env` 共享口令，兼容存量数据
- [ ] 首次登录强制改密（当前由管理员重置密码代替）
- [ ] 生产环境缺 `JWT_SECRET` 时明确报错（当前回退到 dev 密钥，部署前务必显式设置）
- [ ] 妙搭侧平台身份到本框架角色的映射（需先确认平台用户标识与角色字段，当前妙搭模式管理接口依赖平台注入的 roles）

验收（本地 PG + 独立模式实测通过）：管理员 / 普通用户 / 未登录 / 停用账号 / 角色变更五类场景；独立密码登录；用户与组织 CRUD。

### P1：首页与登录页改造 ✅ 已完成

- [x] Semi Design 登录页：品牌展示区 + 登录卡，响应式；系统名/标语集中在 `client/src/lib/brand.ts`
- [x] 表单细节：手机号/口令标签、自动填充、键盘回车提交、密码显隐、加载/禁用态、错误提示；窄屏隐藏品牌区
- [x] 工作台首页：紧凑统计区、部门分布、账户状态、最近用户和按权限显示的快捷入口
- [x] 导航布局：可折叠侧栏、多页签、菜单搜索和窄屏布局
- [x] 已去掉遗留的「FDE 周报系统」字样与部署实现说明，客户可见页面品牌统一
- [ ] 桌面与手机宽度逐页视觉走查（当前完成响应式 CSS，建议在目标设备再确认一遍触控尺寸与对比度）

最新改版的验证结果见第〇节。

### P1.1：系统管理扩展与验收

- [x] 导航配置与按角色预览，角色数据范围与公告授权，岗位与用户关联
- [x] 字典及选项、参数、通知公告、操作日志与独立模式登录日志页面及接口
- [ ] 逐项验证岗位、字典、参数和公告的新增、编辑、删除，以及菜单配置保存后刷新生效
- [ ] 用不同部门和角色的测试账号验证菜单授权、数据范围、公告发布与撤权，并检查日志记录

### P2：从体验版到客户服务器

- [ ] 用一个小型业务贯通：妙搭体验 → 客户服务器部署 → 登录 → 增删改查 → 权限验证；示例业务放独立示例，不强加给模板新建项目
- [ ] 明确体验数据迁移范围：按实际业务提供导出 / 导入 / 校验，处理妙搭人员标识与独立版人员映射；迁移前备份，记录冲突与失败项，可安全重试（妙搭库与文件导出能力先按平台实际接口核实）
- [ ] 加固干净环境构建与首次安装：修复 `dist/shared` 未生成时复制失败，核对数据库连接、迁移执行、运行时依赖、端口；升级保留客户数据与配置，提供备份恢复步骤
- [ ] 未知 API 路径返回 JSON 错误与状态码，不被前端兜底路由接走
- [ ] `setup-domain-ssl.sh`：执行前体检并展示将写入的独立 Nginx 配置；失败时清理新生成配置（不碰已有站点）；验证已有站点共存与证书自动续期

### P3：按项目需要扩展平台能力

选人、部门、群聊、文件组件目前依赖飞书工具包。先盘点业务实际用到哪些，再为独立版接对应实现（人员 / 部门 / 文件存储），通过共用接口供业务调用；每新增一项，两种形态各验证一次。

### 实施与交付要求

- 已有迁移文件保持可用于旧环境，新功能通过新增迁移升级，说明执行顺序、兼容方案与回退方式
- 保留已验证的服务器发布入口与妙搭发布链路；涉及两端的代码分别构建验证，不直接发客户环境
- 对权限、账号迁移、身份映射、构建修复做针对性测试，跑类型检查与项目现有检查；飞书 / 服务器环境暂无法验证的注明原因与验证步骤
- 完成后更新 README 的实际用法、配置与已知限制，把本节完成项标记完成，列明未完事项
