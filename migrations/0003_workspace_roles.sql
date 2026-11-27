-- 角色目录及菜单授权。内置管理员权限由应用固定授予。
BEGIN;

CREATE TABLE IF NOT EXISTS dim_workspace_role (
  role text PRIMARY KEY,
  name text NOT NULL,
  description text NOT NULL DEFAULT '',
  menus text[] NOT NULL DEFAULT ARRAY[]::text[],
  system boolean NOT NULL DEFAULT false
);

INSERT INTO dim_workspace_role (role, name, description, system)
VALUES
  ('admin', '管理员', '管理用户、组织、角色与菜单权限。', true),
  ('super_admin', '超级管理员', '拥有完整的工作台管理权限。', true),
  ('user', '普通用户', '基础账户角色，可叠加其他角色取得菜单访问权限。', true)
ON CONFLICT (role) DO NOTHING;

INSERT INTO dim_workspace_role (role, name)
SELECT DISTINCT role, role FROM dim_app_role
ON CONFLICT (role) DO NOTHING;

CREATE INDEX IF NOT EXISTS idx_dim_app_role_role ON dim_app_role (role);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'dim_app_role_workspace_role_fk' AND conrelid = 'dim_app_role'::regclass
  ) THEN
    ALTER TABLE dim_app_role
      ADD CONSTRAINT dim_app_role_workspace_role_fk
      FOREIGN KEY (role) REFERENCES dim_workspace_role (role);
  END IF;
END;
$$;

COMMIT;
