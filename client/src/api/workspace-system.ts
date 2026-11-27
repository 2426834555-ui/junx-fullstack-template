import { deleteJSON, getJSON, patchJSON, postJSON } from './http';
import type { WorkspaceNavigation } from '../../../shared/workspace-access';
import type {
  WorkspaceAuditKind, WorkspaceAuditPage, WorkspaceDictionary, WorkspaceDictionaryItem, WorkspaceNotice, WorkspacePost, WorkspaceSetting,
} from '../../../shared/workspace-system';

type Rows = { posts: WorkspacePost; dicts: WorkspaceDictionary; settings: WorkspaceSetting };
export type CatalogKind = keyof Rows;
export type CatalogRow = Rows[CatalogKind];
const base = '/api/admin/system';
const part = encodeURIComponent;

function data<T>(url: string, query?: Record<string, string | number>) {
  return getJSON<{ data: T }>(base + url, query).then((result) => result.data);
}

function save(url: string, values: object, key?: string) {
  return key === undefined ? postJSON(base + url, values) : patchJSON(base + url + '/' + part(key), values);
}

export const systemApi = {
  navigation: () => data<WorkspaceNavigation[]>('/navigation'),
  saveMenu: (menu: WorkspaceNavigation) => patchJSON(base + '/navigation/' + part(menu.key), menu),
  createMenu: (values: object) => postJSON(base + '/navigation', values),
  deleteMenu: (key: string) => deleteJSON(base + '/navigation/' + part(key)),
  catalog: <K extends CatalogKind>(kind: K) => data<Rows[K][]>('/catalog/' + kind),
  saveCatalog: (kind: CatalogKind, values: object, key?: string) => save('/catalog/' + kind, values, key),
  deleteCatalog: (kind: CatalogKind, key: string) => deleteJSON(base + '/catalog/' + kind + '/' + part(key)),
  dictionaryItems: (dictionary: string) => data<WorkspaceDictionaryItem[]>('/dictionary/' + part(dictionary) + '/items'),
  saveDictionaryItem: (dictionary: string, values: object, key?: string) => save('/dictionary/' + part(dictionary) + '/items', values, key),
  deleteDictionaryItem: (dictionary: string, key: string) => deleteJSON(base + '/dictionary/' + part(dictionary) + '/items/' + part(key)),
  notices: () => data<WorkspaceNotice[]>('/notices'),
  saveNotice: (values: object, key?: string) => save('/notices', values, key),
  deleteNotice: (key: string) => deleteJSON(base + '/notices/' + part(key)),
  audit: (kind: WorkspaceAuditKind, keyword: string, page: number) => data<WorkspaceAuditPage>('/audit/' + kind, { keyword, page }),
};
export const catalogQuery = <K extends CatalogKind>(kind: K) => ({
  queryKey: ['workspace', 'catalog', kind],
  queryFn: () => systemApi.catalog(kind),
});
