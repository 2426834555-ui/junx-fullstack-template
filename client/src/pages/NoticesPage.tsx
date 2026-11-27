import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import Button from '@douyinfe/semi-ui/lib/es/button';
import Input from '@douyinfe/semi-ui/lib/es/input';
import Modal from '@douyinfe/semi-ui/lib/es/modal';
import Popconfirm from '@douyinfe/semi-ui/lib/es/popconfirm';
import Switch from '@douyinfe/semi-ui/lib/es/switch';
import Table from '@douyinfe/semi-ui/lib/es/table';
import Tag from '@douyinfe/semi-ui/lib/es/tag';
import TextArea from '@douyinfe/semi-ui/lib/es/input/textarea';
import Toast from '@douyinfe/semi-ui/lib/es/toast';
import { Plus, Search } from 'lucide-react';
import { systemApi } from '../api/workspace-system';
import { WorkspacePageHeading } from '../components/workspace';
import { useWorkspaceUser } from '../layouts/AppShell';
import type { WorkspaceNotice } from '../../../shared/workspace-system';

type Draft = Omit<WorkspaceNotice, 'updatedAt' | 'key'> & { key?: string };
export const noticesQuery = { queryKey: ['workspace', 'notices'], queryFn: systemApi.notices };

export default function NoticesPage() {
  const user = useWorkspaceUser();
  const canEdit = Boolean(user?.actions.includes('notices:write'));
  const client = useQueryClient();
  const notices = useQuery(noticesQuery);
  const [keyword, setKeyword] = useState('');
  const [draft, setDraft] = useState<Draft | null>(null);
  const [reading, setReading] = useState<WorkspaceNotice | null>(null);
  const save = useMutation({
    mutationFn: (item: Draft) => systemApi.saveNotice(item, item.key),
    onSuccess: () => { void client.invalidateQueries(noticesQuery); setDraft(null); Toast.success('公告已保存'); },
    onError: (error) => Toast.error(error.message),
  });
  const remove = useMutation({
    mutationFn: systemApi.deleteNotice,
    onSuccess: () => { void client.invalidateQueries(noticesQuery); Toast.success('公告已删除'); },
    onError: (error) => Toast.error(error.message),
  });
  const columns = [
    { title: '公告标题', dataIndex: 'title', render: (title: string, item: WorkspaceNotice) => (
      <button type="button" className="workspace-text-action" onClick={() => setReading(item)}>{title}</button>
    ) },
    { title: '状态', dataIndex: 'published', width: 105, render: (published: boolean) => <Tag color={published ? 'green' : 'grey'}>{published ? '已发布' : '草稿'}</Tag> },
    { title: '更新时间', dataIndex: 'updatedAt', width: 190, render: (value: string) => new Date(value).toLocaleString('zh-CN') },
    ...(canEdit ? [{ title: '操作', width: 110, render: (_: unknown, item: WorkspaceNotice) => (
      <div className="workspace-table-actions">
        <Button size="small" theme="borderless" onClick={() => setDraft(item)}>编辑</Button>
        <Popconfirm title="删除该公告？" onConfirm={() => remove.mutate(item.key)}>
          <Button size="small" theme="borderless" type="danger">删除</Button>
        </Popconfirm>
      </div>
    ) }] : []),
  ];
  const filtered = (notices.data ?? []).filter((item) => item.title.toLowerCase().includes(keyword.trim().toLowerCase()));

  return (
    <>
      <WorkspacePageHeading title="通知公告" description={canEdit ? '维护草稿与已发布公告。' : '查看已发布的系统公告。'}
        action={canEdit && <Button theme="solid" type="primary" icon={<Plus size={16} />} onClick={() => setDraft({ title: '', content: '', published: false })}>新建公告</Button>} />
      <section className="workspace-panel workspace-directory">
        <header className="workspace-directory-toolbar workspace-system-toolbar">
          <Input value={keyword} onChange={setKeyword} prefix={<Search size={16} aria-hidden="true" />} placeholder="搜索公告标题" aria-label="搜索公告" showClear />
          <span className="workspace-muted">共 {filtered.length} 条</span>
        </header>
        {notices.isError && <p role="alert" className="workspace-system-error">{notices.error.message}</p>}
        <Table rowKey="key" size="small" columns={columns} dataSource={filtered} loading={notices.isFetching}
          scroll={{ x: 550 }} pagination={{ pageSize: 15 }} empty={<span className="workspace-table-empty">暂无公告</span>} />
      </section>
      {draft && (
        <Modal visible title={draft.key ? '编辑公告' : '新建公告'} className="workspace-dialog" width={580}
          okText="保存" onOk={() => save.mutate(draft)} onCancel={() => setDraft(null)} confirmLoading={save.isPending}>
          <div className="workspace-form-grid workspace-form-single">
            <div className="workspace-field"><label htmlFor="notice-title">标题</label>
              <Input id="notice-title" value={draft.title} maxLength={120} onChange={(title) => setDraft({ ...draft, title })} /></div>
            <div className="workspace-field"><label htmlFor="notice-content">正文</label>
              <TextArea id="notice-content" value={draft.content} maxCount={8000} rows={7} onChange={(content) => setDraft({ ...draft, content })} /></div>
            <div className="workspace-field"><label htmlFor="notice-published">公开发布</label>
              <Switch id="notice-published" checked={draft.published} onChange={(published) => setDraft({ ...draft, published })} /></div>
          </div>
        </Modal>
      )}
      {reading && (
        <Modal visible title={reading.title} footer={null} className="workspace-dialog" width={620} onCancel={() => setReading(null)}>
          <article className="workspace-notice-content">{reading.content}</article>
        </Modal>
      )}
    </>
  );
}
