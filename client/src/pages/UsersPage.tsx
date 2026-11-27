import React, { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import Toast from '@douyinfe/semi-ui/lib/es/toast';
import Table from '@douyinfe/semi-ui/lib/es/table';
import Modal from '@douyinfe/semi-ui/lib/es/modal';
import Button from '@douyinfe/semi-ui/lib/es/button';
import Input from '@douyinfe/semi-ui/lib/es/input';
import Select from '@douyinfe/semi-ui/lib/es/select';
import Tree from '@douyinfe/semi-ui/lib/es/tree';
import Switch from '@douyinfe/semi-ui/lib/es/switch';

import Popconfirm from '@douyinfe/semi-ui/lib/es/popconfirm';
import Space from '@douyinfe/semi-ui/lib/es/space';
import { Folder, Plus, Search, UsersRound } from 'lucide-react';
import { adminApi, workspaceRolesQuery, type AppUser, type OrgNode } from '../api/admin';
import { WorkspaceEmpty, WorkspacePageHeading } from '../components/workspace';
import { useWorkspaceUser } from '../layouts/AppShell';
import { catalogQuery } from '../api/workspace-system';

interface FormState {
  userId?: string;
  userName: string;
  phone: string;
  password: string;
  orgId: string;
  postKey: string;
  position: string;
  email: string;
  roles: string[];
  active: boolean;
}

const EMPTY_FORM: FormState = {
  userName: '', phone: '', password: '', orgId: '', postKey: '', position: '', email: '', roles: ['user'], active: true,
};

const usersQueryKey = ['workspace', 'users'];

export default function UsersPage() {
  const currentUser = useWorkspaceUser();
  const canManage = Boolean(currentUser?.canManage);
  const canManageSuperAdmin = Boolean(currentUser?.roles.includes('super_admin'));
  const queryClient = useQueryClient();
  const [keyword, setKeyword] = useState('');
  const [department, setDepartment] = useState('');
  const [status, setStatus] = useState('');
  const [post, setPost] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);

  const usersQuery = useQuery({
    queryKey: [...usersQueryKey, keyword, department, status, post],
    queryFn: () => adminApi.listUsers({ keyword, orgId: department, status, postKey: post }),
  });
  const orgsQuery = useQuery({ queryKey: ['workspace', 'orgs'], queryFn: adminApi.listOrgs, enabled: Boolean(currentUser?.menus.includes('orgs')) });
  const postsQuery = useQuery({ ...catalogQuery('posts'), enabled: canManage });
  const roleCatalog = useQuery({ ...workspaceRolesQuery, enabled: canManage });
  const users = usersQuery.data ?? [];
  const roleOptions = (roleCatalog.data ?? [])
    .filter((role) => canManageSuperAdmin || role.key !== 'super_admin')
    .map(({ key, name }) => ({ label: name, value: key }));

  function refreshUsers() {
    void queryClient.invalidateQueries({ queryKey: usersQueryKey });
    void queryClient.invalidateQueries(workspaceRolesQuery);
  }

  function canEdit(user: AppUser): boolean {
    return canManage && (canManageSuperAdmin || !user.roles.includes('super_admin'));
  }

  function openCreate() { setForm({ ...EMPTY_FORM }); setModalOpen(true); }

  function openEdit(u: AppUser) {
    setForm({
      userId: u.user_id, userName: u.user_name || '', phone: u.phone || '', password: '',
      orgId: u.org_id || '', postKey: u.post_key || '', position: u.position || '', email: u.email || '',
      roles: u.roles ?? [], active: u.active,
    });
    setModalOpen(true);
  }

  async function save() {
    if (!form.userName.trim()) { Toast.warning('请填写姓名'); return; }
    if (!/^1\d{10}$/.test(form.phone.trim())) { Toast.warning('请输入 11 位手机号'); return; }
    if (!form.userId && !form.password) { Toast.warning('新建用户请设置初始口令'); return; }
    if (!roleCatalog.data) { Toast.warning('请先加载角色目录'); return; }
    setSaving(true);
    try {
      const body: Record<string, unknown> = {
        userName: form.userName.trim(), phone: form.phone.trim(),
        orgId: form.orgId || null, postKey: form.postKey || null, position: form.position || null, email: form.email || null,
        roles: form.roles, active: form.active,
      };
      if (form.password) body.password = form.password;
      if (form.userId) await adminApi.updateUser(form.userId, body);
      else await adminApi.createUser(body);
      Toast.success(form.userId ? '已保存' : '已创建');
      setModalOpen(false);
      refreshUsers();
    } catch (e) {
      Toast.error({ content: (e as Error).message || '保存失败' });
    } finally {
      setSaving(false);
    }
  }

  async function toggleActive(u: AppUser, active: boolean) {
    try {
      await adminApi.setActive(u.user_id, active);
      Toast.success(active ? '已启用' : '已停用');
      refreshUsers();
    } catch (e) {
      Toast.error({ content: (e as Error).message });
    }
  }

  async function remove(u: AppUser) {
    try {
      await adminApi.deleteUser(u.user_id);
      Toast.success('已删除');
      refreshUsers();
    } catch (e) {
      Toast.error({ content: (e as Error).message });
    }
  }

  const columns = [
    {
      title: '用户', dataIndex: 'user_name', width: 145,
      render: (_: unknown, user: AppUser) => (
        <div className="workspace-table-user">
          <span className="workspace-avatar" aria-hidden="true">{(user.user_name || 'U').slice(0, 1)}</span>
          <strong>{user.user_name || '未命名用户'}</strong>
        </div>
      ),
    },
    { title: '手机号', dataIndex: 'phone', width: 112, render: (phone: string) => <span className="workspace-number">{phone || '—'}</span> },
    { title: '部门', dataIndex: 'org_name', width: 107, render: (name: string) => name || <span className="workspace-muted">未分配</span> },
    { title: '岗位', dataIndex: 'position', width: 105, render: (title: string, user: AppUser) => user.post_name || title || '—' },
    {
      title: '角色', dataIndex: 'roles', width: 109,
      render: (roles: string[], user: AppUser) => (
        <div className="workspace-roles">
          {(roles || []).map((role) => (
            <span key={role} className={'workspace-role ' + (role === 'admin' || role === 'super_admin' ? 'is-admin' : '')}>
              {user.role_names?.[role] || role}
            </span>
          ))}
        </div>
      ),
    },
    {
      title: '状态', dataIndex: 'active', width: 93,
      render: (active: boolean, user: AppUser) => (
        <div className="workspace-table-status">
          {canEdit(user) && <Switch checked={active} onChange={(checked) => void toggleActive(user, checked)} size="small" aria-label={'账户启用状态：' + (user.user_name || user.phone || '未命名用户')} />}
          <span>{active ? '启用' : '停用'}</span>
        </div>
      ),
    },
    {
      title: '创建时间', dataIndex: 'created_at', width: 138,
      render: (date: string) => <span className="workspace-number">{date ? new Date(date).toLocaleString('zh-CN') : '—'}</span>,
    },
    {
      title: '操作', dataIndex: 'action', width: 120,
      render: (_: unknown, user: AppUser) => canEdit(user) ? (
        <Space spacing={4}>
          <Button theme="borderless" size="small" onClick={() => openEdit(user)}>编辑</Button>
          <Popconfirm
            title="确认删除该用户？"
            content="删除后不可恢复，其角色关联也会一并移除"
            onConfirm={() => void remove(user)}
          >
            <Button theme="borderless" size="small" type="danger">删除</Button>
          </Popconfirm>
        </Space>
      ) : <span className="workspace-muted">—</span>,
    },
  ];

  const postOptions = (postsQuery.data ?? []).filter(({ key, enabled }) => enabled || key === form.postKey)
    .map(({ key, name }) => ({ value: key, label: name }));
  const departmentTree = buildDepartmentTree(orgsQuery.data ?? []);
  const orgOptions = [{ label: '未分配', value: '' }, ...(orgsQuery.data ?? []).map((o) => ({ label: o.org_name, value: o.org_id }))];

  return (
    <div>
      <WorkspacePageHeading
        title="用户管理"
        description={canManage ? "管理账户、组织归属和角色权限。" : "查看账户、状态和组织归属。"}
        action={canManage && <Button theme="solid" type="primary" icon={<Plus size={18} />} onClick={openCreate}>新建用户</Button>}
      />

      <div className={'workspace-directory-layout' + (departmentTree.length ? ' workspace-directory-with-depts' : '')}>
        {departmentTree.length > 0 && (
          <aside className="workspace-panel workspace-department-filter">
            <h2>部门</h2>
            <Tree treeData={[{ key: 'all', label: '全部部门', children: departmentTree }]} expandAll
              selectedKeys={[department || 'all']} onSelect={(key) => setDepartment(key === 'all' ? '' : key)} aria-label="按部门筛选" />
          </aside>
        )}
      <section className="workspace-panel workspace-directory">
        <header className="workspace-directory-toolbar">
          <div className="workspace-user-filters">
          <Input
            prefix={<Search size={17} aria-hidden="true" />}
            placeholder="搜索姓名或手机号"
            aria-label="搜索姓名或手机号"
            value={keyword}
            onChange={setKeyword}
            showClear
          />
          <Select aria-labelledby="filter-status" value={status} onChange={(value) => setStatus(String(value ?? ''))}
            optionList={[{ value: '', label: '全部状态' }, { value: 'active', label: '启用' }, { value: 'inactive', label: '停用' }]} />
          <span id="filter-status" className="sr-only">按状态筛选</span>
          {postOptions.length > 0 && <Select aria-labelledby="filter-post" value={post} onChange={(value) => setPost(String(value ?? ''))}
            optionList={[{ value: '', label: '全部岗位' }, ...postOptions]} />}
          <span id="filter-post" className="sr-only">按岗位筛选</span>
          {departmentTree.length > 0 && (
            <Select className="workspace-department-select" aria-labelledby="filter-department" value={department}
              onChange={(value) => setDepartment(String(value ?? ''))}
              optionList={[{ value: '', label: '全部部门' }, ...orgOptions.slice(1)]} />
          )}
          <span id="filter-department" className="sr-only">按部门筛选</span>
          </div>
          <span className="workspace-muted">共 {users.length} 位用户</span>
        </header>
        {usersQuery.isError && (
          <div className="workspace-notice" role="alert">
            <span>{usersQuery.error.message}</span>
            <button type="button" className="workspace-text-action" onClick={() => void usersQuery.refetch()}>重试</button>
          </div>
        )}
        <Table
          columns={canManage ? columns : columns.slice(0, -1)}
          dataSource={users}
          loading={usersQuery.isFetching}
          rowKey="user_id"
          size="small"
          scroll={{ x: canManage ? 919 : 799 }}
          pagination={{ pageSize: 10, showSizeChanger: true }}
          emptyText={<WorkspaceEmpty icon={UsersRound} title={keyword ? '没有匹配的用户' : '暂无用户'} description={keyword ? '试试其他姓名或手机号。' : canManage ? '可通过新建用户添加账户。' : undefined} />}
        />
      </section>
      </div>

      {canManage && <Modal
        title={form.userId ? '编辑用户' : '新建用户'}
        visible={modalOpen}
        onOk={() => void save()}
        onCancel={() => setModalOpen(false)}
        confirmLoading={saving}
        okButtonProps={{ disabled: !roleCatalog.data || orgsQuery.isPending || orgsQuery.isError || !postsQuery.data }}
        okText="保存"
        cancelText="取消"
        width={540}
        className="workspace-dialog"
      >
        <div className="workspace-form-grid">
          <Field id="user-name" label="姓名 *">
            <Input id="user-name" value={form.userName} onChange={(v: string) => setForm({ ...form, userName: v })} placeholder="请输入姓名" />
          </Field>
          <Field id="user-phone" label="手机号 *">
            <Input id="user-phone" inputMode="tel" value={form.phone} onChange={(v: string) => setForm({ ...form, phone: v })} placeholder="11 位手机号" maxLength={11} />
          </Field>
          <Field id="user-password" label={form.userId ? '重置口令（留空不改）' : '初始口令 *'}>
            <Input
              id="user-password"
              type="password"
              value={form.password}
              onChange={(v: string) => setForm({ ...form, password: v })}
              placeholder={form.userId ? '留空保持原口令' : '至少 6 位'}
            />
          </Field>
          <Field id="user-org-label" label="所属部门" select>
            <Select aria-labelledby="user-org-label" value={form.orgId} onChange={(v) => setForm({ ...form, orgId: String(v ?? '') })} optionList={orgOptions} loading={orgsQuery.isFetching} style={{ width: '100%' }} />
            {orgsQuery.isError && <Button theme="borderless" size="small" onClick={() => void orgsQuery.refetch()}>重新加载组织</Button>}
          </Field>
          <Field id="user-post-label" label="岗位" select>
            <Select aria-labelledby="user-post-label" value={form.postKey} onChange={(value) => setForm({ ...form, postKey: String(value ?? '') })}
              optionList={[{ label: '未分配', value: '' }, ...postOptions]} loading={postsQuery.isFetching} style={{ width: '100%' }} />
            {postsQuery.isError && <Button theme="borderless" size="small" onClick={() => void postsQuery.refetch()}>重新加载岗位</Button>}
          </Field>
          <Field id="user-position" label="职位备注">
            <Input id="user-position" value={form.position} onChange={(v: string) => setForm({ ...form, position: v })} placeholder="选填" />
          </Field>
          <Field id="user-email" label="邮箱">
            <Input id="user-email" type="email" value={form.email} onChange={(v: string) => setForm({ ...form, email: v })} placeholder="选填" />
          </Field>
          <Field id="user-roles-label" label="角色" select>
            <Select
              aria-labelledby="user-roles-label"
              multiple
              value={form.roles}
              onChange={(v) => setForm({ ...form, roles: (v as string[]) || [] })}
              optionList={roleOptions}
              loading={roleCatalog.isFetching}
              style={{ width: '100%' }}
            />
            {roleCatalog.isError && <Button theme="borderless" size="small" onClick={() => void roleCatalog.refetch()}>重新加载角色</Button>}
          </Field>
          <Field id="user-active" label="状态">
            <Switch id="user-active" checked={form.active} onChange={(v: boolean) => setForm({ ...form, active: v })} />
            <span className="workspace-switch-label">{form.active ? '启用' : '停用'}</span>
          </Field>
        </div>
      </Modal>}
    </div>
  );
}

function Field({ id, label, select = false, children }: {
  id: string;
  label: string;
  select?: boolean;
  children: React.ReactNode;
}) {
  return (
    <div className="workspace-field">
      {select ? <span id={id}>{label}</span> : <label htmlFor={id}>{label}</label>}
      {children}
    </div>
  );
}


interface DepartmentNode { key: string; label: React.ReactNode; children?: DepartmentNode[] }

function buildDepartmentTree(orgs: OrgNode[], parent: string | null = null): DepartmentNode[] {
  return orgs.filter((org) => org.parent_id === parent).map((org) => ({
    key: org.org_id,
    label: <span className="workspace-menu-row"><Folder size={14} aria-hidden="true" />{org.org_name}</span>,
    children: buildDepartmentTree(orgs, org.org_id),
  }));
}
