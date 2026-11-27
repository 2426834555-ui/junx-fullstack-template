import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import ReactECharts from 'echarts-for-react/lib/index';
import Tabs from '@douyinfe/semi-ui/lib/es/tabs';
import { BarChart3, PieChart, type LucideIcon } from 'lucide-react';
import type { Overview } from '../api/admin';
import { WorkspaceEmpty } from './workspace';

const number = new Intl.NumberFormat('zh-CN');
const percent = new Intl.NumberFormat('zh-CN', { style: 'percent', maximumFractionDigits: 1 });
const MOTION_QUERY = '(prefers-reduced-motion: reduce)';

export function useReducedMotion() {
  const [reduced, setReduced] = useState(() => window.matchMedia(MOTION_QUERY).matches);
  useEffect(() => {
    const media = window.matchMedia(MOTION_QUERY);
    function update() { setReduced(media.matches); }
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, []);
  return reduced;
}

function AnimatedNumber({ value, reduced }: { value: number; reduced: boolean }) {
  const previous = useRef(reduced ? value : 0);
  const [display, setDisplay] = useState(previous.current);

  useEffect(() => {
    if (reduced) {
      previous.current = value;
      return;
    }
    const from = previous.current;
    if (from === value) return;
    let frame = 0;
    const start = performance.now();
    function step(now: number) {
      const progress = Math.min((now - start) / 560, 1);
      previous.current = Math.round(from + (value - from) * (1 - (1 - progress) ** 3));
      setDisplay(previous.current);
      if (progress < 1) frame = requestAnimationFrame(step);
    }
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [value, reduced]);

  return <><span className="sr-only">{number.format(value)}</span><span aria-hidden="true">{number.format(reduced ? value : display)}</span></>;
}

export function DashboardMetric({ label, value, icon: Icon, tone, to, reduced }: {
  label: string;
  value?: number;
  icon: LucideIcon;
  tone: string;
  to?: string;
  reduced: boolean;
}) {
  const content = (
    <>
      <div><h2>{label}</h2><strong>{value === undefined ? '—' : <AnimatedNumber value={value} reduced={reduced} />}</strong></div>
      <span className={'workspace-stat-icon tone-' + tone}><Icon size={19} strokeWidth={1.8} aria-hidden="true" /></span>
    </>
  );
  return to
    ? <Link to={to} className="workspace-stat workspace-metric-link">{content}</Link>
    : <article className="workspace-stat">{content}</article>;
}

interface ChartState { loading: boolean; failed: boolean }

export function DashboardDistribution({ values, loading, failed }: ChartState & {
  values: Array<{ name: string; value: number }>;
}) {
  const [metric, setMetric] = useState('count');
  const total = values.reduce((sum, item) => sum + item.value, 0);
  const peak = Math.max(1, ...values.map((item) => item.value));
  const isShare = metric === 'share';
  return (
    <section className="workspace-panel workspace-dashboard-panel">
      <header className="workspace-panel-heading workspace-chart-heading">
        <div><h2>部门人数分布</h2><p>{total > 0 ? '覆盖 ' + number.format(total) + ' 位用户' : '按人数由高到低排列'}</p></div>
        {total > 0 ? (
          <Tabs className="workspace-chart-tabs" type="button" size="small" activeKey={metric} onChange={setMetric} tabList={[
            { itemKey: 'count', tab: '人数' },
            { itemKey: 'share', tab: '占比' },
          ]} />
        ) : <span className="workspace-panel-icon"><BarChart3 size={19} aria-hidden="true" /></span>}
      </header>
      {total > 0 ? (
        <ul className="workspace-distribution" tabIndex={values.length > 5 ? 0 : undefined} aria-label={isShare ? '各组织人数占比' : '各组织人数'}>
          {values.map(({ name, value }) => (
            <li key={name} title={name + ' · ' + number.format(value) + ' 人 · ' + percent.format(value / total)}>
              <span className="workspace-distribution-name">{name}</span>
              <span className="workspace-distribution-track" aria-hidden="true">
                <span style={{ width: value / (isShare ? total : peak) * 100 + '%' }} />
              </span>
              <strong>{isShare ? percent.format(value / total) : number.format(value)}</strong>
            </li>
          ))}
        </ul>
      ) : (
        <WorkspaceEmpty icon={BarChart3} title={failed ? '暂时无法显示数据' : loading ? '正在加载数据…' : '暂无部门分布'} />
      )}
    </section>
  );
}

export function DashboardAccounts({ overview, loading, failed, reduced }: ChartState & {
  overview?: Overview;
  reduced: boolean;
}) {
  const [selected, setSelected] = useState<string | null>(null);
  const total = overview?.users ?? 0;
  const active = overview?.activeUsers ?? 0;
  const statuses = [
    { name: '启用', value: active, color: '#7352d6' },
    { name: '停用', value: total - active, color: '#e5dcef' },
  ];
  const focused = statuses.find(({ name }) => name === selected);
  const chart = {
    animation: !reduced,
    animationDuration: 540,
    tooltip: { trigger: 'item', formatter: '{b}：{c} 人（{d}%）', confine: true },
    series: [{
      type: 'pie',
      radius: ['76%', '94%'],
      selectedMode: 'single',
      selectedOffset: 2,
      label: { show: false },
      stillShowZeroSum: false,
      itemStyle: { borderColor: '#fff', borderWidth: 3, borderRadius: 6 },
      data: statuses.map(({ name, value, color }) => ({
        name, value,
        selected: name === selected,
        itemStyle: { color, opacity: !selected || selected === name ? 1 : 0.38 },
      })),
    }],
  };

  function toggle(name: string) {
    setSelected((current) => current === name ? null : name);
  }

  return (
    <section className="workspace-panel workspace-dashboard-panel">
      <header className="workspace-panel-heading">
        <div><h2>账户状态</h2><p>选择启用或停用，查看该状态占比</p></div>
        <span className="workspace-panel-icon"><PieChart size={19} aria-hidden="true" /></span>
      </header>
      {total > 0 ? (
        <div className="workspace-account-status">
          <div className="workspace-donut">
            <ReactECharts option={chart} style={{ height: '100%', width: '100%' }} onEvents={{ click: ({ name }: { name: string }) => toggle(name) }} />
            <div className="workspace-donut-label" aria-live="polite">
              <strong>{percent.format((focused?.value ?? active) / total)}</strong>
              <span>{focused?.name ?? '启用'}占比</span>
            </div>
          </div>
          <ul className="workspace-legend">
            {statuses.map(({ name, value, color }) => (
              <li key={name}>
                <button type="button" aria-pressed={selected === name} onClick={() => toggle(name)}>
                  <span><i style={{ background: color }} aria-hidden="true" />{name}</span>
                  <strong>{number.format(value)}</strong>
                </button>
              </li>
            ))}
          </ul>
        </div>
      ) : (
        <WorkspaceEmpty icon={PieChart} title={failed ? '暂时无法显示数据' : loading ? '正在加载数据…' : '暂无账户记录'} />
      )}
    </section>
  );
}
