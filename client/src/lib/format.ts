/** 时间与编号的显示格式化 */

/** 「2小时前 / 昨天 / 3天前 / 2026-08-17」 */
export function relativeTime(iso: string): string {
  const then = new Date(iso).getTime();
  if (Number.isNaN(then)) return iso;

  const diff = Date.now() - then;
  const minute = 60 * 1000;
  const hour = 60 * minute;
  const day = 24 * hour;

  if (diff < 0) return formatDate(iso);
  if (diff < minute) return '刚刚';
  if (diff < hour) return `${Math.floor(diff / minute)}分钟前`;
  if (diff < day) return `${Math.floor(diff / hour)}小时前`;
  if (diff < 2 * day) return '昨天';
  if (diff < 30 * day) return `${Math.floor(diff / day)}天前`;
  return formatDate(iso);
}

/** 2026-08-17 */
export function formatDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/** 92% 相似 */
export function formatSimilarity(v?: number): string | null {
  if (typeof v !== 'number') return null;
  return `${Math.round(v * 100)}%`;
}

/** 案例编号 #20260917001 */
export function buildCaseNo(id: string, createdAt: string): string {
  const digits = id.replace(/\D/g, '');
  const d = new Date(createdAt);
  const p = (n: number) => String(n).padStart(2, '0');
  const stamp = Number.isNaN(d.getTime())
    ? ''
    : `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}`;
  return `#${stamp}${digits.slice(-3).padStart(3, '0')}`;
}
