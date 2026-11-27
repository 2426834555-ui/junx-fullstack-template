import React, { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import Button from '@douyinfe/semi-ui/lib/es/button';
import Checkbox from '@douyinfe/semi-ui/lib/es/checkbox';
import Input from '@douyinfe/semi-ui/lib/es/input';
import Modal from '@douyinfe/semi-ui/lib/es/modal';
import Popconfirm from '@douyinfe/semi-ui/lib/es/popconfirm';
import Spin from '@douyinfe/semi-ui/lib/es/spin';
import Select from '@douyinfe/semi-ui/lib/es/select';
import { useWorkspaceUser } from '../layouts/AppShell';
import Tag from '@douyinfe/semi-ui/lib/es/tag';
import Toast from '@douyinfe/semi-ui/lib/es/toast';
import { CircleAlert, LockKeyhole, Pencil, Plus, Search, ShieldCheck, Trash2, UsersRound } from 'lucide-react';
import { adminApi, workspaceRolesQuery } from '../api/admin';
import { WorkspaceEmpty, WorkspacePageHeading } from '../components/workspace';
import { WorkspacePermissionList } from '../components/workspace-permissions';
import { DATA_SCOPES, WORKSPACE_MENUS, type WorkspaceDataScope, type WorkspaceMenuKey, type WorkspaceRole, type WorkspaceRoleInput } from '../../../shared/workspace-access';

type RoleDraft = WorkspaceRoleInput & { key: string; editing: boolean };
const EMPTY_DRAFT: RoleDraft = { key: '', name: '', description: '', menus: [], dataScope: 'all', actions: [], editing: false };

export default function RolesPage() {
  const navigation = useWorkspaceUser()?.navigation;
  const queryClient = useQueryClient();
  const roles = useQuery(workspaceRolesQuery);
  const [params, setParams] = useSearchParams();
  const [filter, setFilter] = useState('');
  const [draft, setDraft] = useState<RoleDraft | null>(null);
  const keyword = filter.trim().toLowerCase();
  const matching = (roles.data ?? []).filter((role) => role.name.toLowerCase().includes(keyword) || role.key.toLowerCase().includes(keyword));
  const selected = matching.find((role) => role.key === params.get('role')) ?? matching[0];

  function selectRole(key: string) {
    setParams({ role: key }, { replace: true });
  }

  const save = useMutation({
    mutationFn: ({ key, name, description, menus, dataScope, actions, editing }: RoleDraft) =>
      editing ? adminApi.updateRole(key, { name, description, menus, dataScope, actions }) : adminApi.createRole({ key, name, description, menus, dataScope, actions }),
    onSuccess: (role) => {
      queryClient.setQueryData<WorkspaceRole[]>(workspaceRolesQuery.queryKey, (previous = []) => {
        if (previous.some(({ key }) => key === role.key)) return previous.map((item) => item.key === role.key ? role : item);
        return [...previous, role];
      });
      void queryClient.invalidateQueries(workspaceRolesQuery);
      setFilter('');
      selectRole(role.key);
      setDraft(null);
      Toast.success('角色已保存');
    },
    onError: (error) => Toast.error(error.message),
  });

  const remove = useMutation({
    mutationFn: adminApi.deleteRole,
    onSuccess: (_, key) => {
      queryClient.setQueryData<WorkspaceRole[]>(workspaceRolesQuery.queryKey, (previous = []) => previous.filter((role) => role.key !== key));
      void queryClient.invalidateQueries(workspaceRolesQuery);
      Toast.success('角色已删除');
    },
    onError: (error) => Toast.error(error.message),
  });

  function submit() {
    if (!draft) return;
    if (!draft.name.trim()) {
      Toast.warning('请输入角色名称');
      return;
    }
    if (!draft.editing && !/^[a-z][a-z0-9_-]{1,39}$/.test(draft.key.trim())) {
      Toast.warning('角色标识使用 2–40 位小写字母、数字、下划线或连字符，并以字母开头');
      return;
    }
    save.mutate(draft);
  }

  return (
    <div>
      <WorkspacePageHeading
        title="角色管理"
        description="新建角色，配置可查看的菜单，再到用户管理中分配角色。"
        action={<Button type="primary" theme="solid" icon={<Plus size={18} />} onClick={() => setDraft(EMPTY_DRAFT)}>新建角色</Button>}
      />

      <div className="workspace-access-grid">
        <section className="workspace-panel workspace-access-index" aria-label="角色列表">
          <header className="workspace-panel-heading">
            <div><h2>角色列表</h2><p>共 {roles.data?.length ?? 0} 个角色</p></div>
            <span className="workspace-panel-icon"><ShieldCheck size={19} aria-hidden="true" /></span>
          </header>
          <Input value={filter} onChange={setFilter} prefix={<Search size={16} />} showClear placeholder="搜索角色名称或标识" aria-label="搜索角色" />
          {roles.isPending && <div className="workspace-session-state"><Spin tip="正在加载角色…" /></div>}
          {roles.isError && (
            <div className="workspace-session-state">
              <WorkspaceEmpty icon={CircleAlert} title="角色列表加载失败" description={roles.error.message} />
              <Button onClick={() => void roles.refetch()}>重试</Button>
            </div>
          )}
          {!roles.isPending && !roles.isError && (
            matching.length ? (
              <ul className="workspace-role-list">
                {matching.map((role) => (
                  <li key={role.key}>
                    <button type="button" className="workspace-role-choice" aria-pressed={selected?.key === role.key} onClick={() => selectRole(role.key)}>
                      <span className="workspace-role-icon"><ShieldCheck size={18} aria-hidden="true" /></span>
                      <span className="workspace-role-choice-name"><strong>{role.name}</strong><small>{role.key}</small></span>
                      <span className="workspace-role-members"><UsersRound size={15} aria-hidden="true" />{role.memberCount}<span className="sr-only"> 位成员</span></span>
                    </button>
                  </li>
                ))}
              </ul>
            ) : <WorkspaceEmpty icon={Search} title="没有匹配的角色" />
          )}
        </section>

        <section className="workspace-panel workspace-access-detail" aria-label="角色详情">
          {selected ? (
            <>
              <div className="workspace-access-profile">
                <span className="workspace-role-icon"><ShieldCheck size={24} aria-hidden="true" /></span>
                <div className="workspace-access-profile-copy">
                  <div className="workspace-access-title"><h2>{selected.name}</h2><Tag color={selected.system ? 'violet' : 'grey'}>{selected.system ? '系统角色' : '自定义角色'}</Tag></div>
                  <p>{selected.description || '暂无描述'}</p>
                </div>
                {!selected.system && (
                  <div className="workspace-access-actions">
                    <Button theme="light" icon={<Pencil size={15} />} onClick={() => setDraft({ ...selected, editing: true })}>编辑</Button>
                    <Popconfirm title="删除这个角色？" content="角色的菜单设置也会被移除。" onConfirm={() => remove.mutate(selected.key)}>
                      <Button type="danger" theme="borderless" icon={<Trash2 size={15} />} disabled={selected.memberCount > 0} loading={remove.isPending}>删除</Button>
                    </Popconfirm>
                  </div>
                )}
              </div>
              <div className="workspace-access-summary">
                <div><strong>{selected.memberCount}</strong><span>关联用户</span></div>
                <div><strong>{selected.menus.length}<small> / {WORKSPACE_MENUS.length}</small></strong><span>可查看菜单</span></div>
                <p>数据范围：{DATA_SCOPES.find(({ key }) => key === selected.dataScope)?.label}</p>
                {selected.system && <p><LockKeyhole size={15} aria-hidden="true" />系统角色的权限固定</p>}
                {!selected.system && selected.memberCount > 0 && <p>移除用户关联后可删除该角色</p>}
              </div>
              <h3 className="workspace-access-subtitle">菜单授权</h3>
              <WorkspacePermissionList keys={selected.menus} labels={navigation} />
              {selected.actions.includes('notices:write') && <p className="workspace-role-action-grant">操作权限：发布、编辑和删除公告</p>}
            </>
          ) : <WorkspaceEmpty icon={ShieldCheck} title="选择角色查看权限" />}
        </section>
      </div>

      {draft && (
        <Modal
          visible
          title={draft.editing ? '编辑角色' : '新建角色'}
          className="workspace-dialog"
          width={540}
          okText="保存角色"
          cancelText="取消"
          confirmLoading={save.isPending}
          onCancel={() => { if (!save.isPending) setDraft(null); }}
          onOk={submit}
        >
          <div className="workspace-form-grid workspace-role-form">
            <div className="workspace-field">
              <label htmlFor="role-name">角色名称</label>
              <Input id="role-name" value={draft.name} maxLength={40} onChange={(name) => setDraft({ ...draft, name })} placeholder="例如：人事查看员" />
            </div>
            <div className="workspace-field">
              <label htmlFor="role-key">角色标识</label>
              <Input id="role-key" value={draft.key} maxLength={40} disabled={draft.editing} onChange={(key) => setDraft({ ...draft, key })} placeholder="例如：hr_viewer" />
            </div>
            <div className="workspace-field workspace-role-form-wide">
              <label htmlFor="role-description">角色描述</label>
              <Input id="role-description" value={draft.description} maxLength={200} onChange={(description) => setDraft({ ...draft, description })} placeholder="说明适用人员或使用场景" />
            </div>
            <div className="workspace-field workspace-role-form-wide">
              <span id="role-data-scope">数据范围</span>
              <Select aria-labelledby="role-data-scope" style={{ width: '100%' }} value={draft.dataScope}
                onChange={(value) => setDraft({ ...draft, dataScope: value as WorkspaceDataScope })}
                optionList={DATA_SCOPES.map(({ key, label }) => ({ value: key, label }))} />
            </div>
            <div className="workspace-field workspace-role-form-wide">
              <span id="role-menu-label">可查看的菜单</span>
              <Checkbox.Group
                aria-labelledby="role-menu-label"
                type="card"
                direction="vertical"
                value={draft.menus}
                onChange={(menus: WorkspaceMenuKey[]) => setDraft({ ...draft, menus, actions: menus.includes('notices') ? draft.actions : [] })}
                options={WORKSPACE_MENUS.filter((menu) => menu.assignable).map(({ key, label, description }) => ({ value: key, label: navigation?.find((menu) => menu.key === key)?.label ?? label, extra: description }))}
              />
              <Checkbox disabled={!draft.menus.includes('notices')} checked={draft.actions.includes('notices:write')}
                onChange={(event) => setDraft({ ...draft, actions: event.target.checked ? ['notices:write'] : [] })}>
                允许发布、编辑和删除公告
              </Checkbox>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
