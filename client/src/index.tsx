// Semi Design 的 React 19 适配器：必须在使用任何 Semi 组件之前 import
import '@douyinfe/semi-ui/react19-adapter';
import React from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import ConfigProvider from '@douyinfe/semi-ui/lib/es/configProvider';
import { ErrorBoundary } from 'react-error-boundary';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

import { AppContainer } from '@lark-apaas/client-toolkit/components/AppContainer';
import { ErrorRender } from '@lark-apaas/client-toolkit/components/ErrorRender';

import RoutesComponent from './app.tsx';
import './index.css';
import { createPortal } from 'react-dom';
import { Toaster } from '@client/src/components/ui/sonner';
import LoginPage from './pages/LoginPage';
import { authToken } from './api/http';
import { initTheme } from './lib/theme';

// 首屏渲染前应用主题（配色 + 明暗 + 跟随系统），避免深浅色闪烁
initTheme();

const CLIENT_BASE_PATH = process.env.CLIENT_BASE_PATH || '/';
const IS_SERVER = process.env.MIAODA_BUILD_TARGET === 'standalone';

/** 独立模式未登录时只显示登录页；妙搭模式原样渲染（IS_SERVER 恒 false） */
const needsLogin = IS_SERVER && !authToken.get() && location.pathname !== '/login';

/** 选人组件（business-ui/UserSelect）依赖 react-query */
const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: 1, refetchOnWindowFocus: false } },
});

const MainApp = () => {
  // 独立服务器模式：登录页 / 未登录门禁（妙搭模式这两个分支都不会进入）
  if (IS_SERVER && location.pathname === '/login') return <LoginPage />;
  if (needsLogin) return <LoginPage />;

  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter basename={CLIENT_BASE_PATH}>
        <AppContainer defaultTheme="light">
          <ErrorBoundary
            fallbackRender={({ error, resetErrorBoundary }) => (
              <ErrorRender
                error={error as Error}
                resetErrorBoundary={resetErrorBoundary}
              />
            )}
          >
            <RoutesComponent />
            {createPortal(<Toaster />, document.body)}
          </ErrorBoundary>
        </AppContainer>
      </BrowserRouter>
    </QueryClientProvider>
  );
};

/** ConfigProvider 放最外层：登录页与业务页都拿到 Semi 主题/上下文 */
createRoot(document.getElementById('root')!).render(
  <ConfigProvider>
    <MainApp />
  </ConfigProvider>,
);
