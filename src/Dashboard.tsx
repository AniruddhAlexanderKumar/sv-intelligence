import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { intelligenceFunnelStages, intelligenceMetrics, intelligenceSections, type IntelligenceSection } from './metrics';
import { ApiError, get } from './client';
import { Button, Card, Input, Select, Spinner } from './ui';

type Cell = {
  datasetId: string; version: number; metric: string; dimension: string;
  cadence: string; unit: string; period: string; bucket: string; value: number;
};
const sections: Record<IntelligenceSection,string> = {
  behaviour:'User Behaviour', development:'Product Development', ai:'AI Interaction',
  journey:'Journey', design:'Design Studio', market:'Market Intelligence'
};
const dimensions = {
  industry:'Industry', product:'Product category', stage:'Development stage',
  feature:'Feature', cohort:'Cohort', category:'Category', overall:'Overall'
};
const labels = { count:'', percent:'%', minutes:' min', days:' days', average:'' };
const format = (value: number, unit: string) => value.toLocaleString() + (labels[unit as keyof typeof labels] ?? '');
const labelBucket = (bucket: string) => bucket === 'overall' ? 'Overall' : bucket.replaceAll('-',' ');

export function SvIntelligencePage({ signOut, signingOut }: { signOut: () => void; signingOut: boolean }) {
  const [section,setSection] = useState<IntelligenceSection>('behaviour');
  const [metric,setMetric] = useState('daily_active');
  const [dimension,setDimension] = useState('');
  const [bucket,setBucket] = useState('');
  const [from,setFrom] = useState('');
  const [to,setTo] = useState('');
  const [active,setActive] = useState('');
  const validRange = !from || !to || from <= to;
  const query = new URLSearchParams({ section, metric });
  if (dimension) query.set('dimension',dimension);
  if (from) query.set('from',from);
  if (to) query.set('to',to);
  const data = useQuery({
    queryKey:['sv-intelligence',query.toString()],
    queryFn:() => get<{cells:Cell[];truncated:boolean;exportEnabled:boolean}>(`/api/gateway?action=dashboard&${query}`),
    enabled:validRange,
    retry:false
  });
  const metrics: Record<string,string> = intelligenceMetrics[section];
  const metricCells = useMemo(() => data.data?.cells.filter(cell => cell.metric === metric) ?? [],[data.data,metric]);
  const buckets = [...new Set(metricCells.map(cell => cell.bucket))].sort();
  const selectedBucket = buckets.includes(bucket) ? bucket : buckets[0];
  const series = metricCells.filter(cell => cell.bucket === selectedBucket).slice(0,24).reverse();
  const chosen = series.find(cell => cell.period === active) ?? series.at(-1);
  const last = series.at(-1);
  const previous = series.at(-2);
  const max = Math.max(1,...series.map(cell => cell.value));
  const periods = [...new Set(metricCells.map(cell => cell.period))].slice(0,8).reverse();
  const viewed = metricCells.filter(cell => !bucket || cell.bucket === selectedBucket);
  const distribution = metricCells.filter(cell => cell.period === periods.at(-1) && cell.bucket !== 'overall').slice(0,12);
  const funnel = metric === 'funnel';
  if (funnel) distribution.sort((a,b) => intelligenceFunnelStages.indexOf(a.bucket)-intelligenceFunnelStages.indexOf(b.bucket));
  const hasBreakdown = distribution.length > 0;
  const maxDistribution = Math.max(1,...distribution.map(cell => cell.value));
  const grid = new Map(metricCells.map(cell => [cell.period + ':' + cell.bucket,cell]));
  const disabled = data.error instanceof ApiError && data.error.status === 404;
  const change = last && previous ? last.value - previous.value : null;
  const changeLabel = change === null || !last ? 'No earlier period' : `${change > 0 ? '+' : ''}${format(change, last.unit === 'percent' ? 'points' : last.unit)}${last.unit === 'percent' ? ' pp' : ''}`;
  function clearFilters() {
    setFrom(''); setTo(''); setDimension(''); setBucket(''); setActive('');
  }
  const runLabel = funnel ? 'Stage funnel' : metric === 'industries' ? 'Industry distribution'
    : ['development','journey'].includes(section) ? 'Development stage breakdown' : 'Latest reporting period';

  return <main className="min-h-screen bg-slate-50 text-slate-950 dark:bg-zinc-950 dark:text-zinc-50">
    <header className="border-b border-slate-200 bg-white dark:border-zinc-800 dark:bg-zinc-900">
      <div className="mx-auto flex max-w-6xl flex-wrap items-end justify-between gap-4 px-5 py-5 sm:px-8">
        <div><h1 className="text-2xl font-semibold tracking-tight">SV Intelligence</h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-zinc-300">Approved Solution Velocity reports</p></div>
        <Button size="sm" variant="secondary" onClick={signOut} disabled={signingOut}>{signingOut ? 'Signing out…' : 'Sign out'}</Button>
      </div>
    </header>
    <div className="mx-auto max-w-6xl space-y-5 px-5 py-5 sm:px-8">
      <nav aria-label="Intelligence sections" className="flex flex-wrap gap-2">
        {intelligenceSections.map(key => <Button key={key} size="sm" variant={section === key ? 'primary' : 'secondary'}
          aria-pressed={section === key} onClick={() => {
            setSection(key);setMetric(Object.keys(intelligenceMetrics[key])[0]);setDimension('');setBucket('');setActive('');
          }}>{sections[key]}</Button>)}
      </nav>
      <Card className="space-y-3 p-4 text-sm">
        <div className="flex flex-wrap items-end gap-3">
          <label className="min-w-0 flex-1 sm:max-w-sm">Metric<Select aria-label="Metric" value={metric} onChange={event => {
            setMetric(event.target.value); setBucket(''); setActive('');
          }}>
            {Object.entries(metrics).map(([key,label]) => <option key={key} value={key}>{label}</option>)}
          </Select></label>
          {buckets.length > 1 && <label className="min-w-0 flex-1 sm:max-w-xs">Chart group<Select aria-label="Chart group" value={selectedBucket} onChange={event => {
            setBucket(event.target.value); setActive('');
          }}>
            {buckets.map(key => <option key={key} value={key}>{labelBucket(key)}</option>)}
          </Select></label>}
        </div>
        <details className="border-t border-slate-100 pt-3 dark:border-zinc-800">
          <summary className="cursor-pointer font-medium">Date range and breakdown{(from || to || dimension) ? ' · Filtered' : ''}</summary>
          <div className="mt-3 grid gap-3 sm:grid-cols-3">
            <label>From<Input type="date" value={from} max={to || undefined} onChange={event => {setFrom(event.target.value); setActive('');}} /></label>
            <label>To<Input type="date" value={to} min={from || undefined} onChange={event => {setTo(event.target.value); setActive('');}} /></label>
            <label>Breakdown<Select aria-label="Breakdown" value={dimension} onChange={event => {setDimension(event.target.value);setBucket('');setActive('');}}>
              <option value="">Published breakdown</option>
              {Object.entries(dimensions).map(([key,label]) => <option key={key} value={key}>{label}</option>)}
            </Select></label>
          </div>
          {(from || to || dimension) && <Button size="sm" variant="secondary" className="mt-3" onClick={clearFilters}>Clear filters</Button>}
        </details>
      </Card>
      {!validRange && <p role="alert">The end date must be on or after the start date.</p>}
      {validRange && data.isLoading && <Spinner label="Loading approved statistics" />}
      {validRange && data.isError && <Card className="space-y-2 p-5">
        <p role="alert">{disabled ? 'SV Intelligence is unavailable.' : data.error.message}</p>
        {!disabled && <Button variant="secondary" onClick={() => void data.refetch()}>Retry</Button>}
      </Card>}
      {validRange && data.isSuccess && <>
        {data.data.truncated && <p className="text-sm">Showing up to 2,000 approved cells. Narrow the date range to see the rest.</p>}
        {!last ? <Card className="p-8">
          <h2 className="font-semibold">No approved data</h2>
          <p role="status" className="mt-2 text-sm text-slate-600 dark:text-zinc-300">{from || to || dimension
            ? 'No results match these filters.' : `No figures are published for ${metrics[metric].toLowerCase()} yet.`}</p>
          {(from || to || dimension) && <Button size="sm" variant="secondary" className="mt-3" onClick={clearFilters}>Clear filters</Button>}
        </Card> : <>
          <Card className="flex flex-wrap items-end justify-between gap-4 p-5">
            <div><h2 className="text-sm font-medium">{metrics[metric]} · {labelBucket(last.bucket)}</h2>
              <p className="mt-1 text-3xl font-semibold tabular-nums">{format(last.value,last.unit)}</p>
              <p className="mt-1 text-xs text-slate-600 dark:text-zinc-300">{last.period}</p></div>
            <p className="text-sm text-slate-600 dark:text-zinc-300">{changeLabel}{change !== null && ' since the previous period'}</p>
          </Card>
          <div className={hasBreakdown ? 'grid gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]' : ''}>
            <Card className="space-y-3 p-5">
              <h2 className="font-semibold">Trend over time</h2>
              <p aria-live="polite" className="text-sm text-slate-600 dark:text-zinc-300">{chosen?.period} · {format(chosen?.value ?? 0,last.unit)}</p>
              <div className="flex h-36 items-end gap-1 border-b border-slate-300 dark:border-zinc-700">
                {series.map(cell => <button key={cell.period} type="button" aria-pressed={chosen?.period === cell.period}
                  aria-label={`${cell.period}: ${format(cell.value,cell.unit)}`} title={`${cell.period} · ${format(cell.value,cell.unit)}`}
                  onFocus={() => setActive(cell.period)} onClick={() => setActive(cell.period)}
                  className="min-w-0 flex-1 rounded-t bg-blue-300 hover:bg-blue-600 aria-pressed:bg-blue-700 dark:bg-blue-800 dark:aria-pressed:bg-blue-400"
                  style={{height:`${Math.max(3,cell.value/max*100)}%`}} />)}
              </div>
              <div className="flex justify-between text-xs"><span>{series[0]?.period}</span><span>{last.period}</span></div>
            </Card>
            {hasBreakdown && <Card className="space-y-3 p-5">
              <h2 className="font-semibold">{runLabel}</h2>
              {distribution.map(cell => <div key={cell.bucket} className="space-y-1 text-xs">
                <div className="flex justify-between gap-2"><span>{labelBucket(cell.bucket)}</span><span>{format(cell.value,cell.unit)}</span></div>
                <div className={funnel ? 'flex h-4 justify-center' : 'h-2 rounded bg-slate-100 dark:bg-zinc-800'}>
                  <div className="h-full rounded bg-teal-600" style={{width:`${cell.value/maxDistribution*100}%`}} />
                </div>
              </div>)}
            </Card>}
          </div>
          {buckets.length > 1 && <details className="overflow-x-auto rounded-xl border border-slate-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900">
            <summary className="mb-3 cursor-pointer font-semibold">{metric === 'retention' ? 'Retention matrix' : 'Group activity heatmap'}</summary>
            <table className="w-full text-sm"><thead><tr><th scope="col" className="text-left">Group</th>
              {periods.map(period => <th scope="col" key={period} className="px-2 pb-2 text-right">{period}</th>)}</tr></thead>
              <tbody>{buckets.slice(0,12).map(key => <tr key={key}><th scope="row" className="text-left font-medium">{labelBucket(key)}</th>
                {periods.map(period => {const cell = grid.get(period + ':' + key); return <td key={period} className="px-2 py-1 text-right tabular-nums"
                  style={cell ? {backgroundColor:`rgb(14 165 233 / ${Math.min(.32,.06+cell.value/Math.max(max,maxDistribution)*.22)})`} : undefined}>
                  {cell ? format(cell.value,cell.unit) : '—'}</td>;})}
              </tr>)}</tbody>
            </table>
          </details>}
          <details className="overflow-x-auto rounded-xl border border-slate-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900">
            <summary className="cursor-pointer font-semibold">Data table and export</summary>
            <div className="mt-3">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2"><h2 className="font-semibold">Approved data</h2>
              {data.data.exportEnabled && <div className="flex flex-wrap gap-3">
                {[...new Map(viewed.map(cell => [cell.datasetId,cell])).values()].map(cell =>
                  <a key={cell.datasetId} className="text-sm underline" href={`/api/gateway?action=export&id=${cell.datasetId}`}>Download version {cell.version}</a>)}
              </div>}</div>
            <table className="w-full text-left text-sm"><thead><tr>{['Period','Group','Value','Dataset version'].map(label => <th scope="col" key={label} className="p-2">{label}</th>)}</tr></thead>
              <tbody>{viewed.slice(0,80).map(cell => <tr key={cell.period+':'+cell.bucket} className="border-t border-slate-200 dark:border-zinc-800">
                <td className="p-2">{cell.period}</td><td className="p-2">{labelBucket(cell.bucket)}</td><td className="p-2 tabular-nums">{format(cell.value,cell.unit)}</td><td className="p-2">{cell.version}</td>
              </tr>)}</tbody>
            </table>
            {viewed.length > 80 && <p className="mt-2 text-sm text-slate-600 dark:text-zinc-300">Showing the latest 80 rows. Filter by date or group for earlier rows.</p>}
            </div>
          </details>
        </>}
      </>}
    </div>
  </main>;
}
