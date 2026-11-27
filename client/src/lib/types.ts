/**
 * 前后端通用类型（模板内置版）。
 *
 * 这里只放与业务无关的通用契约。业务类型请在你的项目里
 * 新建 shared/api.interface.ts 并把本文件改为转发：
 *   export * from '@shared/api.interface';
 */

/** 统一成功响应包装：业务接口返回 { ok: true, data: T } */
export interface ApiOk<T> {
  ok: true;
  data: T;
}

/** 统一失败响应包装 */
export interface ApiErr {
  ok: false;
  error: {
    code: string;
    message: string;
    details?: string;
    timestamp?: number;
  };
}

/** 接口返回联合体 */
export type ApiResult<T> = ApiOk<T> | ApiErr;
