import React, { useEffect, useState } from 'react';
import Button from '@douyinfe/semi-ui/lib/es/button';
import Input from '@douyinfe/semi-ui/lib/es/input';
import { CircleAlert, Eye, EyeOff, Layers3, LockKeyhole, Network, Rocket, ShieldCheck, Smartphone } from 'lucide-react';
import { authToken } from '../api/http';
import { BRAND, applyBrandTitle } from '../lib/brand';
import { WorkspaceBrand } from '../components/workspace';

const FEATURE_ICONS = { deploy: Rocket, auth: ShieldCheck, data: Layers3 };

export default function LoginPage() {
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [visible, setVisible] = useState(false);

  useEffect(() => { applyBrandTitle(); }, []);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (busy) return;

    if (!/^1\d{10}$/.test(phone.trim())) {
      setError('请输入 11 位手机号');
      return;
    }
    if (!password) {
      setError('请输入口令');
      return;
    }

    setError('');
    setBusy(true);
    try {
      const response = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone: phone.trim(), password }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data?.ok) {
        setError(data?.error?.message || '登录失败，请检查手机号和口令');
        return;
      }
      authToken.set(data.data.token);
      location.href = '/';
    } catch {
      setError('网络异常，请重试');
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="workspace workspace-login">
      <section className="workspace-login-main" aria-labelledby="login-title">
        <div className="workspace-login-header"><WorkspaceBrand /></div>
        <div className="workspace-login-form-wrap">
          <span className="workspace-login-key"><LockKeyhole size={24} strokeWidth={1.7} aria-hidden="true" /></span>
          <h1 id="login-title">登录工作台</h1>
          <p>使用你的手机号和口令进入管理控制台。</p>
          <form className="workspace-login-form" onSubmit={(event) => void submit(event)}>
            <div className="workspace-login-field">
              <label htmlFor="login-phone">手机号</label>
              <Input
                id="login-phone"
                size="large"
                value={phone}
                onChange={(value) => { setPhone(value); setError(''); }}
                placeholder="请输入 11 位手机号"
                prefix={<Smartphone size={17} aria-hidden="true" />}
                autoComplete="username"
                inputMode="tel"
                maxLength={11}
              />
            </div>
            <div className="workspace-login-field">
              <label htmlFor="login-pwd">口令</label>
              <Input
                id="login-pwd"
                size="large"
                type={visible ? 'text' : 'password'}
                value={password}
                onChange={(value) => { setPassword(value); setError(''); }}
                placeholder="请输入登录口令"
                prefix={<LockKeyhole size={17} aria-hidden="true" />}
                suffix={
                  <button className="workspace-password-toggle" type="button" onClick={() => setVisible(!visible)} aria-label={visible ? '隐藏口令' : '显示口令'}>
                    {visible ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}
                  </button>
                }
                autoComplete="current-password"
              />
            </div>
            {error && (
              <div className="workspace-notice workspace-login-error" role="alert">
                <CircleAlert size={17} aria-hidden="true" /><span>{error}</span>
              </div>
            )}
            <Button theme="solid" type="primary" htmlType="submit" size="large" block loading={busy}>
              登录
            </Button>
          </form>
          <p className="workspace-login-help">需要开通账户？请联系你的管理员。</p>
        </div>
      </section>

      <aside className="workspace-login-story" aria-label={BRAND.name}>
        <div className="workspace-login-story-heading">
          <h2>{BRAND.slogan}</h2>
          <p>统一管理身份、权限与组织，支持妙搭和独立服务器发布。</p>
        </div>
        <div className="workspace-login-art" aria-hidden="true">
          <div className="workspace-orbit workspace-orbit-outer" />
          <div className="workspace-orbit workspace-orbit-inner" />
          <span className="workspace-art-tile workspace-art-network"><Network /></span>
          <span className="workspace-art-tile workspace-art-layers"><Layers3 /></span>
          <span className="workspace-art-tile workspace-art-shield"><ShieldCheck /></span>
        </div>
        <ul className="workspace-login-features">
          {BRAND.features.map((feature) => {
            const Icon = FEATURE_ICONS[feature.key as keyof typeof FEATURE_ICONS];
            return (
              <li key={feature.key}>
                {Icon && <Icon size={17} strokeWidth={1.7} aria-hidden="true" />}
                <span>{feature.title}</span>
              </li>
            );
          })}
        </ul>
      </aside>
    </main>
  );
}
