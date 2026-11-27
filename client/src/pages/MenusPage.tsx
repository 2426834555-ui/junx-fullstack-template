import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import Button from '@douyinfe/semi-ui/lib/es/button';
import Input from '@douyinfe/semi-ui/lib/es/input';
import Modal from '@douyinfe/semi-ui/lib/es/modal';
import Select from '@douyinfe/semi-ui/lib/es/select';
import Switch from '@douyinfe/semi-ui/lib/es/switch';
import Table from '@douyinfe/semi-ui/lib/es/table';
import Tabs from '@douyinfe/semi-ui/lib/es/tabs';
import Tag from '@douyinfe/semi-ui/lib/es/tag';
import Toast from '@douyinfe/semi-ui/lib/es/toast';
import { ExternalLink, Pencil, Plus, Trash2 } from 'lucide-react';
import { workspaceRolesQuery, workspaceSessionKey } from '../api/admin';
import { systemApi } from '../api/workspace-system';
import { WorkspacePageHeading } from '../components/workspace';
import { WorkspacePermissionList, WORKSPACE_MENU_ICONS } from '../components/workspace-permissions';
import { pageByKey } from '../components/workspace-navigation';
import { WORKSPACE_SECTIONS, type WorkspaceNavigation, type WorkspaceSection } from '../../../shared/workspace-access';

const navigationQuery = { queryKey: ['workspace', 'menu-settings'], queryFn: systemApi.navigation };
type NavigationRow = WorkspaceNavigation & { id: string; isGroup?: boolean; children?: NavigationRow[] };
type MenuDraft = { label: string; group: WorkspaceSection; order: number; visible: boolean; url: string };

const emptyDraft: MenuDraft = { label: '', group: 'workspace', order: 100, visible: true, url: '' };

export default function MenusPage() {
  const client = useQueryClient();
  const menus = useQuery(navigationQuery);
  const roles = useQuery(workspaceRolesQuery);
  // 编辑：只能是已有菜单（内置或外链）
  const [editDraft, setEditDraft] = useState<{ key: string; external: boolean } & MenuDraft | null>(null);
  // 新增：创建外链菜单
  const [createDraft, setCreateDraft] = useState<MenuDraft | null>(null);
  const [roleKey, setRoleKey] = useState('admin');
  const role = roles.data?.find(({ key }) => key === roleKey);

  const folders = WORKSPACE_SECTIONS.map((section): NavigationRow => ({
    id: section.key, key: 'menus', group: section.key, label: section.label, order: 0, visible: true, isGroup: true,
    children: (menus.data ?? []).filter(({ group }) => group === section.key).map((item) => ({ ...item, id: item.key })),
  })).filter(({ children }) => children?.length);

  function refresh() {
    return Promise.all([client.invalidateQueries(navigationQuery), client.invalidateQueries({ queryKey: workspaceSessionKey })]);
  }

  const edit = useMutation({
    mutationFn: (draft: MenuDraft & { key: string }) => systemApi.saveMenu({ key: draft.key, label: draft.label, group: draft.group, order: draft.order, visible: draft.visible, url: draft.url || undefined }),
    onSuccess: async () => { await refresh(); setEditDraft(null); Toast.success('菜单已更新'); },
    onError: (error) => Toast.error(error.message),
  });
  const create = useMutation({
    mutationFn: (draft: MenuDraft) => systemApi.createMenu(draft),
    onSuccess: async () => { await refresh(); setCreateDraft(null); Toast.success('外链菜单已创建'); },
    onError: (error) => Toast.error(error.message),
  });
  const remove = useMutation({
    mutationFn: (key: string) => systemApi.deleteMenu(key),
    onSuccess: async () => { await refresh(); Toast.success('外链菜单已删除'); },
    onError: (error) => Toast.error(error.message),
  });

  function openEdit(menu: NavigationRow) {
    setEditDraft({ key: menu.key, external: Boolean(menu.external || menu.url), label: menu.label, group: menu.group, order: menu.order, visible: menu.visible, url: menu.url ?? '' });
  }

  const columns = [
    { title: '菜单名称', dataIndex: 'label', render: (label: string, menu: NavigationRow) => {
      if (menu.isGroup) return <strong>{label}</strong>;
      const Icon = (WORKSPACE_MENU_ICONS as Record<string, typeof Pencil>)[menu.key] ?? (menu.external ? ExternalLink : Pencil);
      return <span className="workspace-menu-row"><Icon size={16} aria-hidden="true" />{label}{menu.external && <Tag size="small" color="blue">外链</Tag>}</span>;
    } },
    { title: '路由 / 链接', dataIndex: 'key', width: 180, render: (key: string, menu: NavigationRow) => {
      if (menu.isGroup) return '—';
      if (menu.external) return <a href={menu.url} target="_blank" rel="noopener noreferrer" className="workspace-table-truncate">{menu.url}</a>;
      return <code>{pageByKey.get(menu.key)?.path ?? key}</code>;
    } },
    { title: '排序', dataIndex: 'order', width: 70, render: (order: number, menu: NavigationRow) => menu.isGroup ? '—' : order },
    { title: '导航状态', width: 100, render: (_: unknown, menu: NavigationRow) => menu.isGroup ? '—' : <Tag color={menu.visible ? 'green' : 'grey'}>{menu.visible ? '显示' : '隐藏'}</Tag> },
    { title: '操作', width: 140, render: (_: unknown, menu: NavigationRow) => menu.isGroup ? null : (
      <span className="workspace-table-actions">
        <Button theme="borderless" size="small" icon={<Pencil size={13} />} onClick={() => openEdit(menu)}>编辑</Button>
        {menu.external && (
          <Button theme="borderless" type="danger" size="small" icon={<Trash2 size={13} />} loading={remove.isPending}
            onClick={() => { if (window.confirm(`删除外链菜单「${menu.label}」？`)) remove.mutate(menu.key); }}>删除</Button>
        )}
      </span>
    ) },
  ];

  return (
    <>
      <WorkspacePageHeading title="菜单管理" description="维护导航菜单的显示、排序和显隐；可新增外链菜单指向外部地址。"
        action={<Button icon={<Plus size={15} />} onClick={() => setCreateDraft({ ...emptyDraft })}>新增外链菜单</Button>} />
      <section className="workspace-panel workspace-directory workspace-system-tabs">
        <Tabs type="line">
          <Tabs.TabPane tab="导航目录" itemKey="tree">
            {menus.isError && <p className="workspace-system-error" role="alert">{menus.error.message}</p>}
            <Table columns={columns} rowKey="id" dataSource={folders} size="small" loading={menus.isFetching}
              pagination={false} scroll={{ x: 760 }} defaultExpandAllRows />
          </Tabs.TabPane>
          <Tabs.TabPane tab="按角色预览" itemKey="preview">
            <div className="workspace-menu-preview">
              <label id="workspace-role-picker">选择角色</label>
              <Select aria-labelledby="workspace-role-picker" value={roleKey} onChange={(value) => setRoleKey(String(value))}
                optionList={(roles.data ?? []).map(({ name, key }) => ({ label: name, value: key }))} loading={roles.isFetching} />
              {roles.isError && <p className="workspace-system-error" role="alert">{roles.error.message}</p>}
              {role && <WorkspacePermissionList keys={role.menus} labels={menus.data} />}
            </div>
          </Tabs.TabPane>
        </Tabs>
      </section>

      {/* 编辑菜单 */}
      {editDraft && (
        <Modal title={editDraft.external ? '编辑外链菜单' : '编辑菜单'} visible className="workspace-dialog" width={480} okText="保存" cancelText="取消" confirmLoading={edit.isPending}
          onCancel={() => setEditDraft(null)} onOk={() => edit.mutate({ key: editDraft.key, ...editDraft, url: editDraft.url })}>
          <div className="workspace-form-grid">
            <div className="workspace-field">
              <label htmlFor="menu-title">菜单名称</label>
              <Input id="menu-title" value={editDraft.label} maxLength={40} onChange={(label) => setEditDraft({ ...editDraft, label })} />
            </div>
            <div className="workspace-field">
              <span id="menu-section">所属目录</span>
              <Select value={editDraft.group} aria-labelledby="menu-section" style={{ width: '100%' }}
                onChange={(value) => setEditDraft({ ...editDraft, group: value as WorkspaceSection })}
                optionList={WORKSPACE_SECTIONS.map(({ key, label }) => ({ value: key, label }))} />
            </div>
            <div className="workspace-field">
              <label htmlFor="menu-order">显示排序</label>
              <Input id="menu-order" type="number" value={String(editDraft.order)} onChange={(value) => setEditDraft({ ...editDraft, order: Number(value) })} />
            </div>
            <div className="workspace-field">
              <label htmlFor="menu-visible">在导航中显示</label>
              <Switch id="menu-visible" checked={editDraft.visible} disabled={editDraft.key === 'dashboard' || editDraft.key === 'menus'}
                onChange={(visible) => setEditDraft({ ...editDraft, visible })} />
            </div>
            {editDraft.external && (
              <div className="workspace-field workspace-form-single">
                <label htmlFor="menu-url">外链地址</label>
                <Input id="menu-url" value={editDraft.url} placeholder="https://example.com" onChange={(url) => setEditDraft({ ...editDraft, url })} />
              </div>
            )}
          </div>
        </Modal>
      )}

      {/* 新增外链菜单 */}
      {createDraft && (
        <Modal title="新增外链菜单" visible className="workspace-dialog" width={480} okText="创建" cancelText="取消" confirmLoading={create.isPending}
          onCancel={() => setCreateDraft(null)} onOk={() => create.mutate(createDraft)}>
          <div className="workspace-form-grid">
            <div className="workspace-field">
              <label htmlFor="new-menu-title">菜单名称</label>
              <Input id="new-menu-title" value={createDraft.label} maxLength={40} placeholder="如：帮助文档" onChange={(label) => setCreateDraft({ ...createDraft, label })} />
            </div>
            <div className="workspace-field">
              <span id="new-menu-section">所属目录</span>
              <Select value={createDraft.group} aria-labelledby="new-menu-section" style={{ width: '100%' }}
                onChange={(value) => setCreateDraft({ ...createDraft, group: value as WorkspaceSection })}
                optionList={WORKSPACE_SECTIONS.map(({ key, label }) => ({ value: key, label }))} />
            </div>
            <div className="workspace-field">
              <label htmlFor="new-menu-order">显示排序</label>
              <Input id="new-menu-order" type="number" value={String(createDraft.order)} onChange={(value) => setCreateDraft({ ...createDraft, order: Number(value) })} />
            </div>
            <div className="workspace-field">
              <label htmlFor="new-menu-visible">在导航中显示</label>
              <Switch id="new-menu-visible" checked={createDraft.visible} onChange={(visible) => setCreateDraft({ ...createDraft, visible })} />
            </div>
            <div className="workspace-field workspace-form-single">
              <label htmlFor="new-menu-url">外链地址（必填）</label>
              <Input id="new-menu-url" value={createDraft.url} placeholder="https://example.com" onChange={(url) => setCreateDraft({ ...createDraft, url })} />
              <p className="workspace-muted" style={{ marginTop: 6, fontSize: '0.8rem' }}>仅支持指向外部地址（http/https）。内置页面菜单由代码注册，不在此新增。</p>
            </div>
          </div>
        </Modal>
      )}
    </>
  );
}
