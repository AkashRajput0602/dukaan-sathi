import { useState } from 'react';
import { Download } from 'lucide-react';
import { api } from '../services/api.js';
import { downloadCsv, fmtDate, fmtDay, money, qty } from '../services/format.js';
import { useApp, useLoad } from '../context/AppContext.jsx';
import { SERIES, RankBars, TimeChart } from '../components/charts.jsx';
import { Loading, Notice, PageHead } from '../components/ui.jsx';
import PeriodPicker from '../components/PeriodPicker.jsx';
import { LowStock, ProfitNote } from './Overview.jsx';

const Line = ({ label, value, strong, minus }) => <tr className={strong ? 'border-t border-ink-100 font-bold' : ''}><td className="td">{label}</td><td className="td num" data-no-translate>{minus && value ? '−' : ''}{money(value)}</td></tr>;

function PeriodReport({ period }) {
  const { language } = useApp();
  const { data: r, error, loading: dim } = useLoad(() => api.period(period), [period]);
  if (!r) return error ? <Notice tone="error">{error}</Notice> : <Loading />;
  const t = r.totals;
  const save = () => downloadCsv(`report-${r.from}-${r.to}.csv`, ['date', 'revenue', 'cost of goods', 'gross profit', 'expenses', 'net profit', 'purchases'], r.trend.map((d) => [d.date, d.revenue, d.cogs, d.grossProfit, d.expenses, d.netProfit, d.purchases]));
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between"><p className="text-sm text-ink-700" data-no-translate>{fmtDay(r.from, language)} – {fmtDay(r.to, language)}</p><button className="btn-ghost" onClick={save}><Download className="h-4 w-4" /><span>Export</span></button></div>
      <ProfitNote t={t} />
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <section className="card p-4"><h2 className="mb-1 font-semibold">Profit</h2>
          <table className="w-full"><tbody><Line label="Sales" value={t.revenue} />{t.uncostedRevenue > 0 && <Line label="Sales with unknown cost, left out" value={t.uncostedRevenue} minus />}<Line label="Cost of goods sold" value={t.cogs} minus /><Line label="Gross profit" value={t.grossProfit} strong /><Line label="Expenses" value={t.expenses} minus /><Line label="Estimated net profit" value={t.netProfit} strong /></tbody></table>
          {t.stockLoss > 0 && <p className="mt-2 px-3 text-xs text-ink-700"><span>Damaged and expired stock, not subtracted above:</span> <b data-no-translate>{money(t.stockLoss)}</b></p>}</section>
        <section className="card p-4"><h2 className="mb-1 font-semibold">Money in and out</h2>
          <table className="w-full"><tbody><Line label="Received from sales and customers" value={t.cashIn} /><Line label="Paid for purchases and expenses" value={t.cashOut} minus /><Line label="Difference" value={t.cashFlow} strong /><Line label="Stock purchases in this period" value={t.purchases} /></tbody></table>
          <p className="mt-2 px-3 text-xs text-ink-700">Buying stock is not an expense. It becomes a cost when the goods are sold.</p></section>
        <TimeChart title="Revenue and expenses" rows={r.trend} keys={['revenue', 'expenses']} dim={dim} />
        <TimeChart title="Gross profit by day" rows={r.trend} keys={['grossProfit']} kind="columns" dim={dim} />
        <RankBars title="Sales by category" rows={r.categories.map((c) => ({ label: c.name, value: c.total }))} dim={dim} />
        <RankBars title="Expenses by category" color={SERIES.expenses.color} rows={r.expenseByCategory.map((c) => ({ label: c.name, value: c.total }))} dim={dim} />
      </div>
      <section className="card overflow-x-auto p-4"><h2 className="mb-2 font-semibold">Products sold</h2>
        {r.topProducts.length === 0 ? <p className="py-6 text-center text-sm text-ink-700">No entries in this period.</p> : (
          <table className="w-full"><thead><tr><th className="th">Product</th><th className="th num">Quantity</th><th className="th num">Sales</th><th className="th num">Gross profit</th></tr></thead>
            <tbody className="divide-y divide-ink-100">{r.topProducts.map((p) => <tr key={p.productId}><td className="td font-semibold" data-no-translate>{p.displayName ?? p.name}</td><td className="td num" data-no-translate>{qty(p.quantity, p.unit)}</td><td className="td num" data-no-translate>{money(p.revenue)}</td><td className="td num">{p.costKnown ? <span data-no-translate>{money(p.grossProfit)}</span> : <span>Cost unknown</span>}</td></tr>)}</tbody></table>)}
      </section>
    </div>
  );
}

function StockReport() {
  const { language } = useApp();
  const { data: r, error } = useLoad(() => api.inventoryReport());
  if (!r) return error ? <Notice tone="error">{error}</Notice> : <Loading />;
  const low = r.products.filter((p) => p.status !== 'ok' && (p.reorderThreshold > 0 || p.soldLast30 > 0));
  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-3">{[['Stock value now', money(r.value)], ['Products', r.productCount], ['Low or out of stock', r.lowCount]].map(([l, v]) => <div key={l} className="card p-4"><p className="text-sm text-ink-700">{l}</p><p className="text-2xl font-bold" data-no-translate>{v}</p></div>)}</div>
      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2">
        <LowStock items={low} />
        <section className="card p-4"><h2 className="font-semibold">Not sold for 30 days</h2>
          {r.deadStock.length === 0 ? <p className="py-6 text-center text-sm text-ink-700">Everything you have kept for a month has sold at least once.</p> : <>
            <p className="text-sm text-ink-700"><span>Money tied up:</span> <b data-no-translate>{money(r.deadStockValue)}</b></p>
            <ul className="mt-2 divide-y divide-ink-100">{r.deadStock.map((d) => <li key={d._id} className="flex justify-between gap-3 py-2 text-sm"><span><b data-no-translate>{d.displayName ?? d.name}</b><br />{d.lastSale ? <span className="text-ink-700"><span>Last sold</span> <span data-no-translate>{fmtDate(d.lastSale, language)}</span></span> : <span className="text-ink-700">Never sold</span>}</span><span className="num" data-no-translate>{qty(d.qty, d.unit)}<br />{money(d.value)}</span></li>)}</ul></>}
        </section>
      </div>
    </div>
  );
}

export default function Reports() {
  const [tab, setTab] = useState('period'), [period, setPeriod] = useState({ range: 'month' });
  return (
    <>
      <PageHead title="Reports"><div className="flex gap-2" role="group" aria-label="Report">{[['period', 'Sales and profit'], ['stock', 'Stock']].map(([k, l]) => <button key={k} aria-pressed={tab === k} className={`chip ${tab === k ? 'chip-on' : ''}`} onClick={() => setTab(k)}>{l}</button>)}</div></PageHead>
      {tab === 'period' ? <><PeriodPicker value={period} onChange={setPeriod} /><PeriodReport period={period} /></> : <StockReport />}
    </>
  );
}
