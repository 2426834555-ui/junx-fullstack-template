BEGIN;

-- 菜单新增能力：支持"外链菜单"（指向外部 URL 的导航项）
-- 内置页面菜单（WORKSPACE_MENUS 注册的 11 个）仍由代码注册，本表只做展示覆盖；
-- 本迁移让表也能存"非内置"的自定义外链菜单：menu_url 非空即为外链。
ALTER TABLE dim_workspace_menu
  ADD COLUMN IF NOT EXISTS menu_url text;

-- 外链菜单的 menu_key 由后端生成（link-xxxx），这里加注释说明语义（不强制约束）
COMMENT ON COLUMN dim_workspace_menu.menu_url IS '外链地址；非空表示该菜单为新窗口打开的外部链接，空表示内置页面菜单';

COMMIT;
