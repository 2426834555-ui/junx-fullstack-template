import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import Button from '@douyinfe/semi-ui/lib/es/button';
import Input from '@douyinfe/semi-ui/lib/es/input';
import Modal from '@douyinfe/semi-ui/lib/es/modal';
import Popconfirm from '@douyinfe/semi-ui/lib/es/popconfirm';
import Switch from '@douyinfe/semi-ui/lib/es/switch';
import Table from '@douyinfe/semi-ui/lib/es/table';
import Tag from '@douyinfe/semi-ui/lib/es/tag';
import Toast from '@douyinfe/semi-ui/lib/es/toast';
import { Plus, Search } from 'lucide-react';
import { catalogQuery, systemApi, type CatalogKind, type CatalogRow } from '../api/workspace-system';
import { WorkspacePageHeading } from '../components/workspace';
import type { WorkspaceDictionaryItem } from '../../../shared/workspace-system';

const catalogNames = {
  posts: { title: '岗位管理', entry: '岗位', description: '维护岗位名称、编码和启用状态。' },
  dicts: { title: '字典管理', entry: '字典', description: '管理可复用的选项及其取值。' },
  settings: { title: '参数管理', entry: '参数', description: '集中管理应用参数与当前值。' },
};

type Row = CatalogRow | WorkspaceDictionaryItem;
interface Draft {
  key: string;
  name: string;
  description: string;
  value: string;
  enabled: boolean;
  position: number;
  editing: boolean;
}

const blank: Draft = { key: '', name: '', description: '', value: '', enabled: true, position: 0, editing: false };

export default function CatalogPage({ kind }: { kind: CatalogKind }) {
  const [dictionary, setDictionary] = useState<{ key: string; name: string } | null>(null);
  return (
    <CatalogGrid key={dictionary?.key ?? kind} kind={kind} dictionary={dictionary}
      onOpen={(row) => setDictionary({ key: row.key, name: row.name })} onBack={() => setDictionary(null)} />
  );
}

function CatalogGrid({ kind, dictionary, onOpen, onBack }: {
  kind: CatalogKind;
  dictionary: { key: string; name: string } | null;
  onOpen: (row: Row) => void;
  onBack: () => void;
}) {
  const client = useQueryClient();
  const catalog = catalogQuery(kind);
  const queryKey = dictionary ? [...catalog.queryKey, 'items', dictionary.key] : catalog.queryKey;
  const query = useQuery<Row[]>({ queryKey, queryFn: () => dictionary ? systemApi.dictionaryItems(dictionary.key) : catalog.queryFn() });
  const [keyword, setKeyword] = useState('');
  const [draft, setDraft] = useState<Draft | null>(null);
  const content = catalogNames[kind];
  const itemName = dictionary ? '选项' : content.entry;
  const filtered = (query.data ?? []).filter(({ name, key }) => (name + ' ' + key).toLowerCase().includes(keyword.trim().toLowerCase()));
  const reload = () => client.invalidateQueries({ queryKey: catalog.queryKey });

  const save = useMutation({
    mutationFn: (value: Draft) => {
      const key = value.editing ? value.key : undefined;
      return dictionary ? systemApi.saveDictionaryItem(dictionary.key, value, key) : systemApi.saveCatalog(kind, value, key);
    },
    onSuccess: () => { void reload(); setDraft(null); Toast.success(itemName + '已保存'); },
    onError: (error) => Toast.error(error.message),
  });
  const remove = useMutation({
    mutationFn: (key: string) => dictionary ? systemApi.deleteDictionaryItem(dictionary.key, key) : systemApi.deleteCatalog(kind, key),
    onSuccess: () => { void reload(); Toast.success(itemName + '已删除'); },
    onError: (error) => Toast.error(error.message),
  });

  const columns = [
    { title: itemName + '名称', dataIndex: 'name', render: (name: string) => <strong>{name}</strong> },
    { title: kind === 'settings' ? '参数键' : '标识', dataIndex: 'key', width: 175, render: (key: string) => <code>{key}</code> },
    ...(kind === 'settings'
      ? [{ title: '参数值', dataIndex: 'value', render: (value: string) => <span className="workspace-table-truncate" title={value}>{value || '—'}</span> }]
      : [
        { title: '排序', dataIndex: 'position', width: 70 },
        { title: '状态', dataIndex: 'enabled', width: 85, render: (enabled: boolean) => <Tag color={enabled ? 'green' : 'grey'}>{enabled ? '启用' : '停用'}</Tag> },
      ]),
    ...(!dictionary && kind !== 'dicts' ? [{ title: '备注', dataIndex: 'description', render: (text: string) => <span className="workspace-table-truncate" title={text}>{text || '—'}</span> }] : []),
    ...(!dictionary && kind === 'dicts' ? [{ title: '选项数', dataIndex: 'itemCount', width: 80 }] : []),
    { title: '操作', width: !dictionary && kind === 'dicts' ? 178 : 105, render: (_: unknown, row: Row) => (
      <div className="workspace-table-actions">
        {!dictionary && kind === 'dicts' && <Button size="small" theme="borderless" onClick={() => onOpen(row)}>选项</Button>}
        <Button size="small" theme="borderless" onClick={() => setDraft({
          ...blank, ...row, editing: true, description: 'description' in row ? row.description : '', value: 'value' in row ? row.value : '',
        })}>编辑</Button>
        <Popconfirm title={'删除该' + itemName + '？'} content={!dictionary && kind === 'dicts' ? '此字典下的选项将一并删除。' : undefined}
          onConfirm={() => remove.mutate(row.key)}>
          <Button size="small" theme="borderless" type="danger">删除</Button>
        </Popconfirm>
      </div>
    ) },
  ];

  return (
    <>
      <WorkspacePageHeading title={dictionary?.name ?? content.title} description={dictionary ? '字典选项' : content.description}
        action={<div className="workspace-table-actions">
          {dictionary && <Button theme="light" onClick={onBack}>返回字典</Button>}
          <Button theme="solid" type="primary" icon={<Plus size={16} />} onClick={() => setDraft(blank)}>新建{itemName}</Button>
        </div>} />
      <section className="workspace-panel workspace-directory">
        <header className="workspace-directory-toolbar workspace-system-toolbar">
          <Input prefix={<Search size={16} aria-hidden="true" />} value={keyword} onChange={setKeyword} placeholder="搜索名称或标识" aria-label={'搜索' + itemName} showClear />
          <span className="workspace-muted">共 {filtered.length} 条</span>
        </header>
        {query.isError && <p className="workspace-system-error" role="alert">{query.error.message} <Button size="small" theme="borderless" onClick={() => void query.refetch()}>重试</Button></p>}
        <Table rowKey="key" size="small" columns={columns} dataSource={filtered} loading={query.isFetching} pagination={{ pageSize: 15 }}
          scroll={{ x: 600 }} empty={<span className="workspace-table-empty">暂无{itemName}</span>} />
      </section>
      {draft && (
        <Modal title={(draft.editing ? '编辑' : '新建') + itemName} visible className="workspace-dialog" width={500}
          okText="保存" cancelText="取消" onCancel={() => setDraft(null)} onOk={() => save.mutate(draft)} confirmLoading={save.isPending}>
          <div className="workspace-form-grid">
            <div className="workspace-field"><label htmlFor="catalog-name">{itemName}名称</label>
              <Input id="catalog-name" value={draft.name} maxLength={80} onChange={(name) => setDraft({ ...draft, name })} /></div>
            <div className="workspace-field"><label htmlFor="catalog-key">标识</label>
              <Input id="catalog-key" disabled={draft.editing} value={draft.key} maxLength={64} onChange={(key) => setDraft({ ...draft, key })} /></div>
            {kind === 'settings' ? (
              <div className="workspace-field workspace-role-form-wide"><label htmlFor="catalog-value">参数值</label>
                <Input id="catalog-value" value={draft.value} maxLength={3000} onChange={(value) => setDraft({ ...draft, value })} /></div>
            ) : (
              <>
                <div className="workspace-field"><label htmlFor="catalog-order">排序</label>
                  <Input id="catalog-order" type="number" value={String(draft.position)} onChange={(value) => setDraft({ ...draft, position: Number(value) })} /></div>
                <div className="workspace-field"><label htmlFor="catalog-enabled">启用</label>
                  <Switch id="catalog-enabled" checked={draft.enabled} onChange={(enabled) => setDraft({ ...draft, enabled })} /></div>
              </>
            )}
            {!dictionary && (
              <div className="workspace-field workspace-role-form-wide"><label htmlFor="catalog-description">备注</label>
                <Input id="catalog-description" value={draft.description} maxLength={300} onChange={(description) => setDraft({ ...draft, description })} /></div>
            )}
          </div>
        </Modal>
      )}
    </>
  );
}
