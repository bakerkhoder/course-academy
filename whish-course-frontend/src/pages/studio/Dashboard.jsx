import { useMemo, useState } from 'react';
import { Link } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { Bar, BarChart, CartesianGrid, Area, AreaChart, ResponsiveContainer, Tooltip, XAxis, YAxis, LabelList } from 'recharts';
import { AlertTriangle, DollarSign, GraduationCap, UserPlus, Activity, Ticket, ClipboardCheck, Table2 } from 'lucide-react';
import { api } from '../../lib/api';
import { moneyExact, pct, money } from '../../lib/format';
import { PageLoader, Stars, StatusBadge } from '../../components/ui';

const AX = { stroke: 'var(--text-3)', fontSize: 12, tickLine: false, axisLine: false };
const GRID = <CartesianGrid vertical={false} stroke="rgba(255,255,255,0.06)" />;
const shortDay = (d) => new Date(`${d}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });

function Kpi({ icon, label, value, previous, format = (x) => x }) {
  const delta = previous ? (value - previous) / previous : null;
  const cls = delta == null || Math.abs(delta) < 0.005 ? 'flat' : delta > 0 ? 'up' : 'down';
  return (
    <div className="card kpi">
      <div className="label">{icon} {label}</div>
      <div className="value">{format(value)}</div>
      <div className={`delta ${cls}`}>{delta == null ? 'no earlier data' : `${delta > 0 ? '▲' : delta < 0 ? '▼' : ''} ${Math.abs(delta * 100).toFixed(0)}% vs previous period`}</div>
    </div>
  );
}

function ChartTip({ active, payload, label, fmt = (v) => v }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="tooltip">
      <div className="tl">{shortDay(label)}</div>
      {payload.map((p) => (
        <div key={p.dataKey} className="row" style={{ gap: 8 }}><i style={{ width: 10, height: 10, borderRadius: 3, background: p.color, display: 'inline-block' }} />{p.name}: <b>{fmt(p.value)}</b></div>
      ))}
      {payload.length > 1 && <div style={{ marginTop: 4, borderTop: '1px solid var(--border)', paddingTop: 4 }}>Total: <b>{fmt(payload.reduce((s, p) => s + p.value, 0))}</b></div>}
    </div>
  );
}

function Funnel({ courses }) {
  const [id, setId] = useState(courses[0]?.id);
  const { data } = useQuery({ queryKey: ['funnel', id], queryFn: () => api.get(`/admin/analytics/courses/${id}/funnel`), enabled: Boolean(id) });
  const rows = (data?.lessons ?? []).map((l, i) => ({ name: `${i + 1}. ${l.title}`, completed: l.completed, share: data.students ? l.completed / data.students : 0 }));
  return (
    <div className="card chart-card">
      <div className="row spread wrap">
        <div><h3>Where students stop</h3><div className="sub">Students who finished each lesson, out of {data?.students ?? '…'} enrolled</div></div>
        <select className="input" style={{ width: 'auto', height: 36 }} value={id} onChange={(e) => setId(Number(e.target.value))} aria-label="Course">
          {courses.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
        </select>
      </div>
      <ResponsiveContainer width="100%" height={Math.max(160, rows.length * 44 + 20)}>
        <BarChart data={rows} layout="vertical" margin={{ left: 0, right: 56, top: 6 }} barCategoryGap={8}>
          <XAxis type="number" hide domain={[0, data?.students || 1]} />
          <YAxis type="category" dataKey="name" width={200} {...AX} tick={{ fill: 'var(--text-2)', fontSize: 12 }} />
          <Tooltip cursor={{ fill: 'rgba(255,255,255,0.04)' }} content={({ active, payload }) => active && payload?.length ? <div className="tooltip"><b>{payload[0].payload.name}</b><div>{payload[0].value} students ({pct(payload[0].payload.share)})</div></div> : null} />
          <Bar dataKey="completed" fill="var(--series-1)" radius={[0, 4, 4, 0]} maxBarSize={22}>
            <LabelList dataKey="share" position="right" formatter={pct} style={{ fill: 'var(--text-2)', fontSize: 12 }} />
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export default function Dashboard() {
  const [days, setDays] = useState(30);
  const [showTable, setShowTable] = useState(false);
  const { data, isLoading } = useQuery({ queryKey: ['analytics', days], queryFn: () => api.get(`/admin/analytics?days=${days}`) });
  const series = useMemo(() => data?.series ?? [], [data]);
  if (isLoading) return <PageLoader />;
  const { kpis, alerts, courses, bySource } = data;
  const sourceLabel = { payment: 'Whish payment', code: 'Access code', admin: 'Granted by admin', free: 'Free course' };
  const sources = ['payment', 'code', 'free', 'admin'].map((s) => ({ name: sourceLabel[s], n: bySource.find((b) => b.source === s)?.n || 0 }));

  return (
    <>
      <div className="page-head">
        <div><h1>Dashboard</h1><span className="muted">How the academy is doing, last {days} days</span></div>
        <div className="tabs" role="tablist">
          {[7, 30, 90, 365].map((d) => <button key={d} className={days === d ? 'on' : ''} onClick={() => setDays(d)}>{d === 365 ? '1 year' : `${d} days`}</button>)}
        </div>
      </div>

      {(alerts.reviewQueue > 0 || alerts.pendingPayments > 0) && (
        <div className="alerts">
          {alerts.reviewQueue > 0 && <Link to="/studio/courses" className="alert warn"><ClipboardCheck size={18} color="var(--warn)" /> {alerts.reviewQueue} course(s) waiting for your approval</Link>}
          {alerts.pendingPayments > 0 && <Link to="/studio/payments" className="alert warn"><AlertTriangle size={18} color="var(--warn)" /> {alerts.pendingPayments} payment(s) pending over 30 min: re-check them</Link>}
          <Link to="/studio/codes" className="alert"><Ticket size={18} /> {alerts.unusedCodes} unused access codes</Link>
        </div>
      )}

      <div className="kpis">
        <Kpi icon={<DollarSign size={16} />} label="Revenue" value={kpis.revenue.value} previous={kpis.revenue.previous} format={moneyExact} />
        <Kpi icon={<GraduationCap size={16} />} label="New enrollments" value={kpis.enrollments.value} previous={kpis.enrollments.previous} />
        <Kpi icon={<UserPlus size={16} />} label="New customers" value={kpis.newUsers.value} previous={kpis.newUsers.previous} />
        <Kpi icon={<Activity size={16} />} label="Active learners" value={kpis.activeLearners.value} previous={kpis.activeLearners.previous} />
        <div className="card kpi">
          <div className="label">Visitor → buyer</div>
          <div className="value">{pct(kpis.conversion)}</div>
          <div className="delta flat">{kpis.viewers} course-page visitors</div>
        </div>
      </div>

      <div className="charts">
        <div className="card chart-card">
          <div className="row spread">
            <div><h3>Revenue per day</h3><div className="sub">Whish payments and redeemed access codes, USD</div></div>
            <button className="btn ghost sm" onClick={() => setShowTable((s) => !s)}><Table2 size={15} /> {showTable ? 'Chart' : 'Table'}</button>
          </div>
          <div className="legend"><span><i style={{ background: 'var(--series-1)' }} />Whish payments</span><span><i style={{ background: 'var(--series-2)' }} />Access codes</span></div>
          {showTable ? (
            <div className="table-wrap" style={{ maxHeight: 260, overflow: 'auto' }}>
              <table className="table"><thead><tr><th>Day</th><th className="num">Whish</th><th className="num">Codes</th><th className="num">Enrollments</th></tr></thead>
                <tbody>{[...series].reverse().map((s) => <tr key={s.day}><td>{shortDay(s.day)}</td><td className="num">{moneyExact(s.whish)}</td><td className="num">{moneyExact(s.codes)}</td><td className="num">{s.enrollments}</td></tr>)}</tbody></table>
            </div>
          ) : (
            <ResponsiveContainer width="100%" height={260}>
              <BarChart data={series} margin={{ left: -10, right: 6 }} barCategoryGap="18%">
                {GRID}
                <XAxis dataKey="day" tickFormatter={shortDay} {...AX} minTickGap={24} />
                <YAxis {...AX} tickFormatter={(v) => `$${v}`} />
                <Tooltip cursor={{ fill: 'rgba(255,255,255,0.04)' }} content={<ChartTip fmt={moneyExact} />} />
                <Bar dataKey="whish" name="Whish payments" stackId="r" fill="var(--series-1)" stroke="var(--surface)" strokeWidth={1} />
                <Bar dataKey="codes" name="Access codes" stackId="r" fill="var(--series-2)" stroke="var(--surface)" strokeWidth={1} radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          )}
        </div>
        <div className="card chart-card">
          <h3>How students got access</h3>
          <div className="sub">Enrollments by source</div>
          <ResponsiveContainer width="100%" height={260}>
            <BarChart data={sources} layout="vertical" margin={{ left: 0, right: 40 }} barCategoryGap={12}>
              <XAxis type="number" hide />
              <YAxis type="category" dataKey="name" width={124} {...AX} tick={{ fill: 'var(--text-2)', fontSize: 12 }} />
              <Tooltip cursor={{ fill: 'rgba(255,255,255,0.04)' }} content={({ active, payload }) => active && payload?.length ? <div className="tooltip">{payload[0].payload.name}: <b>{payload[0].value}</b></div> : null} />
              <Bar dataKey="n" fill="var(--series-1)" radius={[0, 4, 4, 0]} maxBarSize={26}>
                <LabelList dataKey="n" position="right" style={{ fill: 'var(--text-2)', fontSize: 12 }} />
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div className="card chart-card" style={{ marginBottom: 16 }}>
        <h3>New enrollments per day</h3>
        <div className="sub">All sources combined</div>
        <ResponsiveContainer width="100%" height={200}>
          <AreaChart data={series} margin={{ left: -20, right: 6 }}>
            <defs><linearGradient id="enr" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="var(--series-3)" stopOpacity={0.35} /><stop offset="1" stopColor="var(--series-3)" stopOpacity={0} /></linearGradient></defs>
            {GRID}
            <XAxis dataKey="day" tickFormatter={shortDay} {...AX} minTickGap={24} />
            <YAxis {...AX} allowDecimals={false} />
            <Tooltip content={<ChartTip />} cursor={{ stroke: 'var(--text-3)', strokeDasharray: '3 3' }} />
            <Area type="monotone" dataKey="enrollments" name="Enrollments" stroke="var(--series-3)" strokeWidth={2} fill="url(#enr)" activeDot={{ r: 5, stroke: 'var(--surface)', strokeWidth: 2 }} />
          </AreaChart>
        </ResponsiveContainer>
      </div>

      <h2 style={{ margin: '30px 0 14px', fontSize: '1.2rem' }}>Course performance</h2>
      <div className="table-wrap" style={{ marginBottom: 16 }}>
        <table className="table">
          <thead><tr><th>Course</th><th>Status</th><th className="num">Price</th><th className="num">Visitors</th><th className="num">New students</th><th className="num">Conversion</th><th className="num">Revenue</th><th>Avg. completion</th><th>Rating</th></tr></thead>
          <tbody>
            {courses.map((c) => (
              <tr key={c.id}>
                <td><Link to={`/studio/courses/${c.id}`}><b>{c.title}</b></Link><div className="faint small">{c.totalStudents} students total</div></td>
                <td><StatusBadge status={c.status} /></td>
                <td className="num">{money(c.price)}</td>
                <td className="num">{c.visitors}</td>
                <td className="num">{c.enrollments}</td>
                <td className="num">{pct(c.conversion)}</td>
                <td className="num"><b>{moneyExact(c.revenue)}</b></td>
                <td style={{ minWidth: 140 }}>{c.completion == null ? '—' : <div className="row" style={{ gap: 8 }}><div className="progress grow"><i style={{ width: `${c.completion * 100}%` }} /></div><span className="small">{pct(c.completion)}</span></div>}</td>
                <td>{c.rating ? <span className="row" style={{ gap: 4 }}><Stars value={c.rating} size={12} /> {c.rating}</span> : '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {courses.length > 0 && <Funnel courses={courses} />}
    </>
  );
}
