import { useEffect, useRef, useState } from 'react';
import { useApp } from '../context/AppContext.jsx';
import { compactMoney, fmtDay, money } from '../services/format.js';

/** Colour belongs to the measure everywhere in the app. Order checked for colour-blind separation. */
export const SERIES = { revenue: { label: 'Revenue', color: '#2A78D6' }, expenses: { label: 'Expenses', color: '#EB6834' }, grossProfit: { label: 'Gross profit', color: '#1BAF7A' } };
const H = 210, TOP = 14, BOTTOM = 26, LEFT = 52, RIGHT = 10;

function niceScale(min, max) {
  const span = (max - min) || 1, raw = span / 4, mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw);
  const lo = Math.floor(min / step) * step, hi = Math.ceil(max / step) * step || step;
  return { lo, hi, ticks: Array.from({ length: Math.round((hi - lo) / step) + 1 }, (_, i) => lo + i * step) };
}
function useWidth() {
  const ref = useRef(null), [w, set] = useState(600);
  useEffect(() => { const o = new ResizeObserver(([e]) => set(Math.max(240, e.contentRect.width))); o.observe(ref.current); return () => o.disconnect(); }, []);
  return [ref, w];
}

/** Daily (or monthly) values. kind "columns" for one measure, "lines" for comparing measures on one money axis. */
export function TimeChart({ title, rows, keys, kind = 'lines', dim }) {
  const { language } = useApp();
  const [ref, w] = useWidth();
  const [at, setAt] = useState(null);
  const [table, setTable] = useState(false);
  const values = rows.flatMap((r) => keys.map((k) => r[k]));
  const empty = values.every((v) => !v);
  const { lo, hi, ticks } = niceScale(Math.min(0, ...values), Math.max(0, ...values));
  const band = (w - LEFT - RIGHT) / Math.max(rows.length, 1);
  const x = (i) => LEFT + band * (i + 0.5), y = (v) => TOP + (H - TOP - BOTTOM) * (1 - (v - lo) / (hi - lo));
  const every = Math.ceil(rows.length / Math.max(2, Math.floor((w - LEFT) / 64)));
  const bar = Math.min(24, Math.max(2, band - 2));
  const column = (v, i) => {
    const top = y(Math.max(v, 0)), bottom = y(Math.min(v, 0)), h = bottom - top, r = Math.min(4, h, bar / 2), l = x(i) - bar / 2, rt = l + bar;
    return v >= 0 ? `M${l},${bottom}V${top + r}Q${l},${top} ${l + r},${top}H${rt - r}Q${rt},${top} ${rt},${top + r}V${bottom}Z` : `M${l},${top}V${bottom - r}Q${l},${bottom} ${l + r},${bottom}H${rt - r}Q${rt},${bottom} ${rt},${bottom - r}V${top}Z`;
  };
  const move = (e) => { const b = e.currentTarget.getBoundingClientRect(); setAt(Math.max(0, Math.min(rows.length - 1, Math.floor((e.clientX - b.left - LEFT) / band)))); };
  const key = (e) => { const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (d) { e.preventDefault(); setAt((a) => Math.max(0, Math.min(rows.length - 1, (a ?? (d > 0 ? -1 : rows.length)) + d))); } };
  const sel = at != null ? rows[at] : null;

  return (
    <section className={`card p-4 ${dim ? 'opacity-60' : ''}`}>
      <div className="mb-2 flex items-start justify-between gap-3">
        <div>
          <h2 className="font-semibold">{title}</h2>
          {keys.length > 1 && <ul className="mt-1 flex flex-wrap gap-x-4 text-xs text-ink-700">{keys.map((k) => <li key={k} className="flex items-center gap-1.5"><span className="h-0.5 w-4 rounded" style={{ background: SERIES[k].color }} /><span>{SERIES[k].label}</span></li>)}</ul>}
        </div>
        {!empty && <button className="min-h-[36px] shrink-0 text-sm font-medium text-brand-700 hover:underline" onClick={() => setTable((v) => !v)}>{table ? 'Show chart' : 'Show table'}</button>}
      </div>
      <div ref={ref} className="relative">
        {empty ? <p className="flex h-[160px] items-center justify-center text-sm text-ink-700">No entries in this period.</p> : table ? (
          <div className="max-h-[210px] overflow-auto"><table className="w-full"><thead><tr><th className="th">Date</th>{keys.map((k) => <th key={k} className="th num">{SERIES[k].label}</th>)}</tr></thead>
            <tbody className="divide-y divide-ink-100">{rows.map((r) => <tr key={r.date}><td className="px-3 py-1 text-sm">{fmtDay(r.date, language)}</td>{keys.map((k) => <td key={k} className="num px-3 py-1 text-sm">{money(r[k])}</td>)}</tr>)}</tbody></table></div>
        ) : (
          <svg width={w} height={H} role="img" aria-label={title} tabIndex={0} onKeyDown={key} onBlur={() => setAt(null)} onPointerMove={move} onPointerDown={move} onPointerLeave={() => setAt(null)} className="block touch-pan-y rounded focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand-600" data-no-translate>
            {ticks.map((v) => <g key={v}><line x1={LEFT} x2={w - RIGHT} y1={y(v)} y2={y(v)} stroke={v === 0 ? '#B9C0CD' : '#E6E9EF'} /><text x={LEFT - 8} y={y(v) + 4} textAnchor="end" fontSize="11" fill="#55617C">{compactMoney(v)}</text></g>)}
            {rows.map((r, i) => (i % every === 0 ? <text key={r.date} x={x(i)} y={H - 8} textAnchor="middle" fontSize="11" fill="#55617C">{fmtDay(r.date, language)}</text> : null))}
            {at != null && <line x1={x(at)} x2={x(at)} y1={TOP} y2={H - BOTTOM} stroke="#8A94A8" />}
            {kind === 'columns' ? rows.map((r, i) => (r[keys[0]] ? <path key={r.date} d={column(r[keys[0]], i)} fill={SERIES[keys[0]].color} opacity={at == null || at === i ? 1 : 0.55} /> : null))
              : keys.map((k) => <g key={k}><polyline fill="none" stroke={SERIES[k].color} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" points={rows.map((r, i) => `${x(i)},${y(r[k])}`).join(' ')} />{(at != null || rows.length === 1) && <circle cx={x(at ?? 0)} cy={y(rows[at ?? 0][k])} r="4" fill={SERIES[k].color} stroke="#fff" strokeWidth="2" />}</g>)}
          </svg>
        )}
        {sel && !table && !empty && (
          <div role="status" className="pointer-events-none absolute top-0 z-10 rounded-lg bg-white px-3 py-2 text-xs shadow-lg ring-1 ring-ink-100" style={x(at) > w / 2 ? { right: w - x(at) + 10 } : { left: x(at) + 10 }}>
            <p className="text-ink-700">{fmtDay(sel.date, language)}</p>
            {keys.map((k) => <p key={k} className="mt-0.5 flex items-center gap-2"><span className="h-0.5 w-3" style={{ background: SERIES[k].color }} /><b className="text-sm">{money(sel[k])}</b><span className="text-ink-700">{SERIES[k].label}</span></p>)}
          </div>
        )}
      </div>
    </section>
  );
}

/** Ranked amounts with the value written at the end of each bar. */
export function RankBars({ title, rows, color = SERIES.revenue.color, dim, empty = 'No entries in this period.', names = false }) {
  const max = Math.max(...rows.map((r) => r.value), 1);
  return (
    <section className={`card p-4 ${dim ? 'opacity-60' : ''}`}>
      <h2 className="mb-3 font-semibold">{title}</h2>
      {rows.length === 0 ? <p className="py-8 text-center text-sm text-ink-700">{empty}</p> : (
        <ul className="space-y-3">{rows.map((r) => (
          <li key={r.key ?? r.label} title={r.hint} {...(r.hint ? { 'data-no-translate': true } : {})}>
            <div className="mb-1 flex justify-between gap-3 text-sm"><span className="truncate" {...(names ? { 'data-no-translate': true } : {})}>{r.label}</span><span className="num font-semibold">{money(r.value)}</span></div>
            <div className="h-2.5"><div className="h-full rounded-r" style={{ width: `${Math.max(0.5, (r.value / max) * 100)}%`, background: color }} /></div>
            {r.hint && <p className="mt-0.5 text-xs text-ink-700">{r.hint}</p>}
          </li>))}
        </ul>
      )}
    </section>
  );
}
