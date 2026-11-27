import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import Button from '@douyinfe/semi-ui/lib/es/button';
import Input from '@douyinfe/semi-ui/lib/es/input';
import Table from '@douyinfe/semi-ui/lib/es/table';
import Tag from '@douyinfe/semi-ui/lib/es/tag';
import { RefreshCw, Search } from 'lucide-react';
import { systemApi } from '../api/workspace-system';
import { WorkspacePageHeading } from '../components/workspace';
import type { WorkspaceAuditKind } from '../../../shared/workspace-system';

const actions: Record<string, string> = { POST: '新增', PATCH: '更新', DELETE: '删除', LOGIN: '登录' };

export default function AuditPage({ kind }: { kind: WorkspaceAuditKind }) {
  const [keyword, setKeyword] = useState('');
  const [page, setPage] = useState(1);
  const audit = useQuery({
    queryKey: ['workspace', 'audit', kind, keyword, page],
    queryFn: () => systemApi.audit(kind, keyword, page),
  });
  const logins = kind === 'logins';
  const columns = [
    { title: logins ? '登录账号' : '操作人', dataIndex: 'actor', width: 150 },
    { title: '动作', dataIndex: 'action', width: 95, render: (value: string) => actions[value] ?? value },
    { title: logins ? '登录方式' : '请求路径', dataIndex: 'target', render: (value: string) => <span className="workspace-table-truncate" title={value}>{value}</span> },
    { title: '结果', dataIndex: 'status', width: 110, render: (status: number) => (
      <Tag color={status < 400 ? 'green' : 'red'}>{status < 400 ? '成功' : '失败'} {status}</Tag>
    ) },
    { title: '时间', dataIndex: 'at', width: 180, render: (value: string) => new Date(value).toLocaleString('zh-CN') },
  ];
  return (
    <>
      <WorkspacePageHeading title={logins ? '登录日志' : '操作日志'}
        description={logins ? '查看独立模式的登录记录，手机号按掩码显示。' : '查看后台新增、修改和删除操作的执行结果。'}
        action={<Button theme="light" icon={<RefreshCw size={15} />} loading={audit.isFetching} onClick={() => void audit.refetch()}>刷新</Button>} />
      <section className="workspace-panel workspace-directory">
        <header className="workspace-directory-toolbar workspace-system-toolbar">
          <Input value={keyword} onChange={(value) => { setPage(1); setKeyword(value); }} prefix={<Search size={16} aria-hidden="true" />}
            placeholder={logins ? '搜索登录账号' : '搜索操作人或路径'} aria-label="搜索日志" showClear />
          <span className="workspace-muted">共 {audit.data?.total ?? 0} 条</span>
        </header>
        {audit.isError && <p role="alert" className="workspace-system-error">{audit.error.message}</p>}
        <Table rowKey="id" size="small" columns={columns} dataSource={audit.data?.entries ?? []} loading={audit.isFetching} scroll={{ x: 690 }}
          pagination={{ currentPage: page, pageSize: 20, total: audit.data?.total ?? 0, onPageChange: setPage }}
          empty={<span className="workspace-table-empty">暂无符合条件的记录</span>} />
      </section>
    </>
  );
}
