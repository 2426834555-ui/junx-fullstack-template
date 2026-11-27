import axios from 'axios';
import { axiosForBackend } from '@lark-apaas/client-toolkit/utils/getAxiosForBackend';

/**
 * 部署形态切换（业务 API 调用点零改动，全部收敛在本文件）：
 * - 妙搭（默认）：用平台请求器 axiosForBackend，身份由网关注入
 * - 独立服务器（VITE_DEPLOY_MODE=server）：用普通 axios，Bearer token 鉴权
 */
const IS_SERVER = process.env.MIAODA_BUILD_TARGET === 'standalone';
const TOKEN_KEY = 'standalone_auth_token';

export const authToken = {
  get: () => localStorage.getItem(TOKEN_KEY),
  set: (t: string) => localStorage.setItem(TOKEN_KEY, t),
  clear: () => localStorage.removeItem(TOKEN_KEY),
};

function createStandaloneAxios() {
  const instance = axios.create({ baseURL: '/' });
  instance.interceptors.request.use((cfg) => {
    const token = authToken.get();
    if (token) cfg.headers?.set('Authorization', `Bearer ${token}`);
    return cfg;
  });
  instance.interceptors.response.use(
    (r) => r,
    (err) => {
      if (err?.response?.status === 401) {
        authToken.clear();
        if (location.pathname !== '/login') location.href = '/login';
      }
      return Promise.reject(err);
    },
  );
  return instance;
}

const http = IS_SERVER ? createStandaloneAxios() : axiosForBackend;

/**
 * 统一请求封装
 *
 * 页面永远不直接发请求 —— 全部经过这一层。
 * 好处：以后加鉴权、加重试、换部署形态，只改这一个文件。
 *
 * 后端错误响应统一是 `{ error: { code, message, details } }`
 * （见 server/common/filters/exception.filter.ts），这里把它翻成
 * 一句人话，页面直接把 e.message 显示给师傅就行。
 */

export class ApiError extends Error {
  status?: number;

  constructor(message: string, status?: number) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

interface BackendErrorBody {
  error?: {
    message?: string;
    details?: string;
  };
}

function toApiError(error: unknown): ApiError {
  if (error instanceof ApiError) return error;

  const response = (error as { response?: { status?: number; data?: unknown } })?.response;
  if (response) {
    const body = response.data as BackendErrorBody | undefined;
    const message =
      body?.error?.message ??
      (typeof response.data === 'string' && response.data ? response.data : undefined);
    return new ApiError(message ?? `请求失败（HTTP ${response.status ?? '未知'}）`, response.status);
  }

  if (error instanceof Error && error.name === 'AbortError') {
    return new ApiError('请求超时，请稍后重试');
  }
  if (error instanceof Error) {
    return new ApiError(
      error.message.includes('Network Error') ? '网络异常，请检查连接后重试' : error.message,
    );
  }
  return new ApiError('请求失败，请稍后重试');
}

/** 拼查询串：只带上真正有值的参数，避免 `?q=undefined` */
function withQuery(url: string, query?: Record<string, string | number | undefined>): string {
  if (!query) return url;
  const parts: string[] = [];
  for (const [key, value] of Object.entries(query)) {
    if (value === undefined || value === null || value === '') continue;
    parts.push(`${encodeURIComponent(key)}=${encodeURIComponent(String(value))}`);
  }
  return parts.length ? `${url}?${parts.join('&')}` : url;
}

export async function getJSON<T>(
  url: string,
  query?: Record<string, string | number | undefined>,
): Promise<T> {
  try {
    const response = await http({ url: withQuery(url, query), method: 'GET' });
    return response.data as T;
  } catch (error) {
    throw toApiError(error);
  }
}

export async function postJSON<T>(url: string, body?: unknown): Promise<T> {
  try {
    const response = await http({ url, method: 'POST', data: body ?? {} });
    return response.data as T;
  } catch (error) {
    throw toApiError(error);
  }
}

export async function patchJSON<T>(url: string, body?: unknown): Promise<T> {
  try {
    const response = await http({ url, method: 'PATCH', data: body ?? {} });
    return response.data as T;
  } catch (error) {
    throw toApiError(error);
  }
}

export async function deleteJSON<T>(url: string): Promise<T> {
  try {
    const response = await http({ url, method: 'DELETE' });
    return response.data as T;
  } catch (error) {
    throw toApiError(error);
  }
}
