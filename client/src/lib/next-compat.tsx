/**
 * Next.js 兼容层
 *
 * 原售后 H5 是 Next.js App Router 写的，页面里到处是
 * `useRouter / usePathname` from 'next/navigation' 和 `<Link href>` from 'next/link'。
 * 搬到妙搭（React 19 + React Router 7）后，只把这几个 import 的**来源**换成本文件，
 * 页面主体一行不用动 —— 迁移风险最小的做法。
 *
 * 语义对照：
 *   next useRouter().push(x)   → navigate(x)
 *   next useRouter().replace(x)→ navigate(x, { replace: true })
 *   next useRouter().back()    → navigate(-1)
 *   next usePathname()         → useLocation().pathname（basename 已由 Router 剥掉）
 *   next <Link href>           → react-router <Link to>（这里两个 prop 都收）
 */
import * as React from 'react';
import {
  Link as RouterLink,
  useLocation,
  useNavigate,
  useParams as useRouterParams,
} from 'react-router-dom';

export interface CompatRouter {
  push: (href: string) => void;
  replace: (href: string) => void;
  back: () => void;
  forward: () => void;
  /** Next 的预取，妙搭下无对应能力，保留空实现以免调用点报错 */
  prefetch: (href: string) => void;
}

export function useRouter(): CompatRouter {
  const navigate = useNavigate();
  return React.useMemo<CompatRouter>(
    () => ({
      push: (href: string) => navigate(href),
      replace: (href: string) => navigate(href, { replace: true }),
      back: () => navigate(-1),
      forward: () => navigate(1),
      prefetch: () => undefined,
    }),
    [navigate],
  );
}

export function usePathname(): string {
  return useLocation().pathname;
}

export function useParams<T extends Record<string, string | undefined>>(): T {
  return useRouterParams() as T;
}

export interface CompatLinkProps
  extends Omit<React.AnchorHTMLAttributes<HTMLAnchorElement>, 'href'> {
  /** Next 写法 */
  href?: string;
  /** react-router 写法 */
  to?: string;
  children?: React.ReactNode;
}

/** 同时接受 `href`（Next 写法）与 `to`（React Router 写法）的链接 */
export const Link = React.forwardRef<HTMLAnchorElement, CompatLinkProps>(
  ({ href, to, children, ...rest }, ref) => (
    <RouterLink ref={ref} to={to ?? href ?? '/'} {...rest}>
      {children}
    </RouterLink>
  ),
);
Link.displayName = 'CompatLink';

/** 原 demo 用的是 `import Link from 'next/link'`（默认导入），这里补上同一个对象 */
export default Link;
