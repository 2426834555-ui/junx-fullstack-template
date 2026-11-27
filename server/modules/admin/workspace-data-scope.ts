import { sql } from 'drizzle-orm';
import type { WorkspaceDataScope } from '../../../shared/workspace-access';

export interface AccountDataScope {
  scope: WorkspaceDataScope;
  userId: string;
}

export function departmentFilter(access?: AccountDataScope) {
  if (!access || access.scope === 'all') return sql`SELECT org_id FROM dim_org`;
  if (access.scope !== 'department_tree') {
    return sql`SELECT org_id FROM dim_app_user WHERE user_id = ${access.userId} AND org_id IS NOT NULL`;
  }
  return sql`
    WITH RECURSIVE allowed(org_id) AS (
      SELECT org_id FROM dim_app_user WHERE user_id = ${access.userId} AND org_id IS NOT NULL
      UNION
      SELECT child.org_id FROM dim_org child JOIN allowed ON child.parent_id = allowed.org_id
    )
    SELECT org_id FROM allowed
  `;
}

export function accountFilter(access?: AccountDataScope) {
  if (!access || access.scope === 'all') return sql`true`;
  if (access.scope === 'self') return sql`u.user_id = ${access.userId}`;
  return sql`u.org_id IN (${departmentFilter(access)})`;
}
