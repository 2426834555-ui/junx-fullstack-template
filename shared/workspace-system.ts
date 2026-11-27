export interface WorkspacePost {
  key: string;
  name: string;
  position: number;
  enabled: boolean;
  description: string;
}

export interface WorkspaceDictionary {
  key: string;
  name: string;
  position: number;
  enabled: boolean;
  description: string;
  itemCount: number;
}

export interface WorkspaceDictionaryItem {
  key: string;
  name: string;
  position: number;
  enabled: boolean;
}

export interface WorkspaceSetting {
  key: string;
  name: string;
  value: string;
  description: string;
}

export interface WorkspaceNotice {
  key: string;
  title: string;
  content: string;
  published: boolean;
  updatedAt: string;
}

export type WorkspaceAuditKind = 'operations' | 'logins';

export interface WorkspaceAuditEntry {
  id: string;
  actor: string;
  action: string;
  target: string;
  status: number;
  at: string;
}

export interface WorkspaceAuditPage {
  entries: WorkspaceAuditEntry[];
  total: number;
}
