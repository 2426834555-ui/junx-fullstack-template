import React, { useCallback, useEffect, useState } from 'react';
import Toast from '@douyinfe/semi-ui/lib/es/toast';
import Tree from '@douyinfe/semi-ui/lib/es/tree';
import Modal from '@douyinfe/semi-ui/lib/es/modal';
import Button from '@douyinfe/semi-ui/lib/es/button';
import Input from '@douyinfe/semi-ui/lib/es/input';
import Select from '@douyinfe/semi-ui/lib/es/select';
import Popconfirm from '@douyinfe/semi-ui/lib/es/popconfirm';

import { Building2, Folder, Network, Pencil, Plus, Trash2 } from 'lucide-react';
import { adminApi, type OrgNode } from '../api/admin';
import { WorkspaceEmpty, WorkspacePageHeading } from '../components/workspace';
import { useWorkspaceUser } from '../layouts/AppShell';

interface TreeNode {
  key: string;
  label: React.ReactNode;
  children?: TreeNode[];
}

interface OrgForm {
  orgId?: string;
  orgName: string;
  parentId: string;
  sortOrder: number;
  remark: string;
}

const EMPTY: OrgForm = { orgName: '', parentId: '', sortOrder: 0, remark: '' };

export default function OrgsPage() {
  const canManage = Boolean(useWorkspaceUser()?.canManage);
  const [orgs, setOrgs] = useState<OrgNode[]>([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState<OrgForm>(EMPTY);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    try {
      const data = await adminApi.listOrgs();
      setOrgs(data);
      setSelected((key) => data.some((org) => org.org_id === key) ? key : data[0]?.org_id ?? null);
    } catch (e) {
      Toast.error({ content: (e as Error).message || '加载失败' });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  /** 由扁平列表构建 Tree 数据 */
  function buildTree(parentId: string | null = null): TreeNode[] {
    return orgs
      .filter((o) => o.parent_id === parentId)
      .sort((a, b) => a.sort_order - b.sort_order)
      .map((o) => {
        const children = buildTree(o.org_id);
        return {
          key: o.org_id,
          label: (
            <span className="workspace-org-node">
              <Folder size={16} aria-hidden="true" />
              {o.org_name}
            </span>
          ),
          children: children.length ? children : undefined,
        };
      });
  }

  const treeData = buildTree();
  const current = orgs.find((o) => o.org_id === selected);

  function openCreate(parentId?: string) {
    setForm({ ...EMPTY, parentId: parentId || '' });
    setModalOpen(true);
  }

  function openEdit() {
    if (!current) return;
    setForm({
      orgId: current.org_id, orgName: current.org_name,
      parentId: current.parent_id || '', sortOrder: current.sort_order, remark: current.remark || '',
    });
    setModalOpen(true);
  }

  async function save() {
    if (!form.orgName.trim()) { Toast.warning('请填写组织名称'); return; }
    setSaving(true);
    try {
      const body = {
        orgName: form.orgName.trim(),
        parentId: form.parentId || null,
        sortOrder: Number(form.sortOrder) || 0,
        remark: form.remark || null,
      };
      if (form.orgId) await adminApi.updateOrg(form.orgId, body);
      else await adminApi.createOrg(body);
      Toast.success(form.orgId ? '已保存' : '已创建');
      setModalOpen(false);
      void load();
    } catch (e) {
      Toast.error({ content: (e as Error).message || '保存失败' });
    } finally {
      setSaving(false);
    }
  }

  async function remove() {
    if (!current) return;
    try {
      await adminApi.deleteOrg(current.org_id);
      Toast.success('已删除');
      void load();
    } catch (e) {
      Toast.error({ content: (e as Error).message });
    }
  }

  const parentOptions = [
    { label: '无（顶级组织）', value: '' },
    ...orgs.filter((o) => o.org_id !== form.orgId).map((o) => ({ label: o.org_name, value: o.org_id })),
  ];

  return (
    <div>
      <WorkspacePageHeading
        title="部门管理"
        description={canManage ? "维护部门层级与成员的组织归属。" : "查看部门层级与组织详情。"}
        action={canManage && <Button theme="solid" type="primary" icon={<Plus size={18} />} onClick={() => openCreate()}>新建组织</Button>}
      />
      <div className="workspace-org-grid" aria-busy={loading}>
        <section className="workspace-panel workspace-org-tree">
          <header className="workspace-panel-heading">
            <div><h2>组织树</h2><p>共 {orgs.length} 个组织节点</p></div>
            <span className="workspace-panel-icon"><Network size={19} aria-hidden="true" /></span>
          </header>
          {treeData.length > 0 ? (
            <Tree
              aria-label="组织树"
              treeData={treeData}
              selectedKeys={selected ? [selected] : []}
              onSelect={(key) => setSelected(key)}
              expandAll
              showLine
            />
          ) : (
            <WorkspaceEmpty icon={Network} title={loading ? '正在加载组织…' : '暂无组织'} description={!loading && canManage ? '新建组织后即可维护部门层级。' : undefined} />
          )}
        </section>

        <section className="workspace-panel workspace-org-detail">
          <header className="workspace-panel-heading"><h2>组织详情</h2></header>
          {current ? (
            <>
              <div className="workspace-org-profile">
                <span className="workspace-stat-icon tone-violet"><Building2 size={22} aria-hidden="true" /></span>
                <div>
                  <h3>{current.org_name}</h3>
                  <p>{current.parent_id ? '上级组织 · ' + (orgs.find((org) => org.org_id === current.parent_id)?.org_name || '—') : '顶级组织'}</p>
                </div>
              </div>
              <dl className="workspace-org-info">
                <InfoRow label="组织 ID" value={current.org_id} />
                <InfoRow label="排序" value={String(current.sort_order)} />
                <InfoRow label="备注" value={current.remark || '—'} />
                <InfoRow label="创建时间" value={new Date(current.created_at).toLocaleString('zh-CN')} />
              </dl>
              {canManage && <div className="workspace-org-actions">
                <Button theme="light" icon={<Plus size={16} />} onClick={() => openCreate(current.org_id)}>新增子组织</Button>
                <Button theme="light" icon={<Pencil size={15} />} onClick={openEdit}>编辑</Button>
                <Popconfirm title="确认删除该组织？" content="存在子组织时无法删除" onConfirm={() => void remove()}>
                  <Button theme="borderless" type="danger" icon={<Trash2 size={15} />}>删除</Button>
                </Popconfirm>
              </div>}
            </>
          ) : (
            <WorkspaceEmpty icon={Building2} title="未选择组织" description="从组织树中选择一个节点查看详情。" />
          )}
        </section>
      </div>

      {canManage && <Modal
        title={form.orgId ? '编辑组织' : '新建组织'}
        visible={modalOpen}
        onOk={() => void save()}
        onCancel={() => setModalOpen(false)}
        confirmLoading={saving}
        okText="保存"
        cancelText="取消"
        width={460}
        className="workspace-dialog"
      >
        <div className="workspace-form-grid workspace-form-single">
          <div className="workspace-field">
            <label htmlFor="org-name">组织名称 *</label>
            <Input id="org-name" value={form.orgName} onChange={(v: string) => setForm({ ...form, orgName: v })} placeholder="请输入组织名称" />
          </div>
          <div className="workspace-field">
            <span id="org-parent-label">上级组织</span>
            <Select
              aria-labelledby="org-parent-label"
              value={form.parentId}
              onChange={(v) => setForm({ ...form, parentId: String(v ?? '') })}
              optionList={parentOptions}
              style={{ width: '100%' }}
            />
          </div>
          <div className="workspace-field">
            <label htmlFor="org-order">排序</label>
            <Input
              id="org-order"
              type="number"
              value={String(form.sortOrder)}
              onChange={(v: string) => setForm({ ...form, sortOrder: Number(v) || 0 })}
            />
          </div>
          <div className="workspace-field">
            <label htmlFor="org-remark">备注</label>
            <Input id="org-remark" value={form.remark} onChange={(v: string) => setForm({ ...form, remark: v })} placeholder="选填" />
          </div>
        </div>
      </Modal>}
    </div>
  );
}

function InfoRow({ label, value }: { label: string; value: string }) {
  return <div><dt>{label}</dt><dd>{value}</dd></div>;
}
