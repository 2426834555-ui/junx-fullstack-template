-- 模板最小 Schema：只建独立服务器登录所需的两张表。
-- 妙搭模式下名册与身份由平台提供，这两张表不影响平台链路。
-- 业务表请在后续 0002_xxx.sql 中按你的领域模型追加。

CREATE TABLE IF NOT EXISTS dim_app_user (
  user_id    text PRIMARY KEY,
  user_name  text,
  phone      text UNIQUE,
  active     boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

COMMENT ON TABLE dim_app_user IS '独立服务器模式登录名册：手机号命中此表才允许登录';

CREATE TABLE IF NOT EXISTS dim_app_role (
  user_id text NOT NULL REFERENCES dim_app_user(user_id) ON DELETE CASCADE,
  role    text NOT NULL,
  PRIMARY KEY (user_id, role)
);

COMMENT ON TABLE dim_app_role IS '独立模式用户角色，登录时读入 JWT claims';

-- 起步用管理员：手机号 13800138000，口令由 .env 的 LOGIN_PASSWORD 统一控制。
-- 真实人员请用你的业务导入模块或从平台导出后批量 INSERT。
INSERT INTO dim_app_user (user_id, user_name, phone)
VALUES ('u_local_admin', '本地管理员', '13800138000')
ON CONFLICT (user_id) DO NOTHING;

INSERT INTO dim_app_role (user_id, role)
VALUES ('u_local_admin', 'admin')
ON CONFLICT DO NOTHING;
