-- 管理底座：组织结构 + 用户扩展字段 + 密码
-- 依赖 0001_init.sql；妙搭模式下这些表不影响平台身份链路。

-- 组织结构（无限级树，parent_id 自关联）
CREATE TABLE IF NOT EXISTS dim_org (
  org_id     text PRIMARY KEY,
  org_name   text NOT NULL,
  parent_id  text REFERENCES dim_org(org_id) ON DELETE SET NULL,
  sort_order integer NOT NULL DEFAULT 0,
  remark     text,
  created_at timestamptz NOT NULL DEFAULT now()
);
COMMENT ON TABLE dim_org IS '组织结构树：parent_id 指向上级组织，NULL 为根节点';

CREATE INDEX IF NOT EXISTS idx_dim_org_parent ON dim_org(parent_id);

-- 用户表扩展：独立密码、组织归属、职位、邮箱
ALTER TABLE dim_app_user
  ADD COLUMN IF NOT EXISTS password_hash text,
  ADD COLUMN IF NOT EXISTS org_id       text REFERENCES dim_org(org_id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS position     text,
  ADD COLUMN IF NOT EXISTS email        text,
  ADD COLUMN IF NOT EXISTS updated_at   timestamptz NOT NULL DEFAULT now();
COMMENT ON COLUMN dim_app_user.password_hash IS '独立模式密码哈希 scrypt$salt$hash；为空时回退 .env 共享口令';

-- 演示用组织结构（可安全删除，不影响功能）
INSERT INTO dim_org (org_id, org_name, parent_id, sort_order)
VALUES
  ('org_root', '总公司', NULL, 0),
  ('org_tech', '技术中心', 'org_root', 1),
  ('org_sales', '市场中心', 'org_root', 2)
ON CONFLICT (org_id) DO NOTHING;

-- 把起步管理员挂到根节点
UPDATE dim_app_user SET org_id = 'org_root' WHERE user_id = 'u_local_admin' AND org_id IS NULL;
