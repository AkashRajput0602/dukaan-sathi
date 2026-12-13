import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowDown, ArrowUp, Plus } from 'lucide-react';
import { api } from '../services/api.js';
import { fmtDay, money, qty } from '../services/format.js';
import { useApp, useLoad } from '../context/AppContext.jsx';
import { RankBars, TimeChart } from '../components/charts.jsx';
import { Empty, Loading, Notice, PageHead, Pill } from '../components/ui.jsx';
import PeriodPicker from '../components/PeriodPicker.jsx';
import TransactionList from '../components/TransactionList.jsx';
import EntryDetail from '../components/EntryDetail.jsx';
import EntryForm from '../components/EntryForm.jsx';

/** A comparison appears only when the server found records covering the earlier period. */
export function Kpi({ label, value, change, goodUp = true, note, to }) {
  const up = change > 0, good = up === goodUp;
  const body = (
    <>
      <p className="text-sm text-ink-700">{label}</p>
      <p className="mt-1 text-2xl font-bold" data-no-translate>{money(value)}</p>
      {change != null && change !== 0 && <p className={`mt-1 flex items-center gap-1 text-xs font-semibold ${good ? 'text-gain-600' : 'text-loss-600'}`}>{up ? <ArrowUp className="h-3.5 w-3.5" aria-label="Up" /> : <ArrowDown className="h-3.5 w-3.5" aria-label="Down" />}<span data-no-translate>{Math.abs(change)}%</span><span className="font-normal text-ink-700">than the period before</span></p>}
      {note && <p className="mt-1 text-xs text-ink-700">{note}</p>}
    </>
  );
  return to ? <Link to={to} className="card block p-4 hover:ring-brand-500 focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand-600">{body}</Link> : <div className="card p-4">{body}</div>;
}

export function ProfitNote({ t }) {
  if (t.profitStatus === 'incomplete') return <Notice tone="warn"><span>Profit is incomplete. The cost is unknown for sales worth</span> <b data-no-translate>{money(t.uncostedRevenue)}</b><span>, so they are left out of profit.</span></Notice>;
  if (t.profitStatus === 'estimated') return <Notice tone="warn">Part of the cost is estimated because some stock came in without a price.</Notice>;
  return null;
}

export function LowStock({ items, onRestock }) {
  return (
    <section className="card p-4">
      <h2 className="mb-2 font-semibold">Low stock</h2>
      {items.length === 0 ? <p className="py-6 text-center text-sm text-ink-700">No product is below its low-stock level.</p> : (
        <ul className="divide-y divide-ink-100">{items.map((p) => (
          <li key={p._id} className="flex items-center gap-3 py-2">
            <div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold" data-no-translate>{p.displayName ?? p.name}</p>
              <p className="text-xs text-ink-700"><span>Left</span> <b data-no-translate>{qty(p.stock.qty, p.baseUnit)}</b>{p.suggested && <> · <span>Suggested order</span> <b data-no-translate>{qty(p.suggested.quantity, p.baseUnit)}</b></>}</p></div>
            {p.stock.qty <= 0 && <Pill tone="loss">Out of stock</Pill>}
            {onRestock && <button className="btn-ghost !px-3" onClick={() => onRestock(p)}>Restock</button>}
          </li>))}
        </ul>
      )}
    </section>
  );
}

export default function Overview() {
  const { language } = useApp();
  const [period, setPeriod] = useState({ range: 'week' });
  const { data: r, error, loading } = useLoad(() => api.period(period), [period]);
  const { data: recent } = useLoad(() => api.listTransactions({ limit: 6 }));
  const [openId, setOpenId] = useState(null), [adding, setAdding] = useState(null);
  const dim = loading && Boolean(r), t = r?.totals;
  return (
    <>
      <PageHead title="Overview" note={r && <span data-no-translate>{r.from === r.to ? fmtDay(r.from, language) : `${fmtDay(r.from, language)} – ${fmtDay(r.to, language)}`}</span>}>
        {[['sale', 'Record sale'], ['purchase', 'Add purchase'], ['expense', 'Add expense']].map(([type, label]) => <button key={type} className="btn-ghost" onClick={() => setAdding({ type })}><Plus className="h-4 w-4" /><span>{label}</span></button>)}
      </PageHead>
      <PeriodPicker value={period} onChange={setPeriod} />
      {error && <Notice tone="error">{error}</Notice>}
      {!r ? !error && <Loading /> : <>
        <div className={`grid grid-cols-2 gap-3 lg:grid-cols-5 ${dim ? 'opacity-60' : ''}`}>
          <Kpi label="Sales" value={t.revenue} change={r.change?.revenue} to="/sales" />
          <Kpi label="Gross profit" value={t.grossProfit} change={r.change?.grossProfit} note="Sales minus cost of goods" to="/reports" />
          <Kpi label="Expenses" value={t.expenses} change={r.change?.expenses} goodUp={false} to="/expenses" />
          <Kpi label="Estimated net profit" value={t.netProfit} change={r.change?.netProfit} note="Gross profit minus expenses" to="/reports" />
          <div className="col-span-2 lg:col-span-1"><Kpi label="Stock value now" value={r.inventory.value} note={r.inventory.unvaluedCount > 0 ? 'Some stock has no cost and is not included' : 'At cost'} to="/inventory" /></div>
        </div>
        <ProfitNote t={t} />
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <TimeChart title="Daily sales" rows={r.trend} keys={['revenue']} kind="columns" dim={dim} />
          <TimeChart title="Revenue and expenses" rows={r.trend} keys={['revenue', 'expenses']} dim={dim} />
          <TimeChart title="Gross profit by day" rows={r.trend} keys={['grossProfit']} kind="columns" dim={dim} />
          <RankBars title="Top products by sales" names dim={dim} rows={r.topProducts.slice(0, 6).map((p) => ({ key: p.productId, label: p.displayName ?? p.name, value: p.revenue }))} />
          <RankBars title="Sales by category" dim={dim} rows={r.categories.map((c) => ({ label: c.name, value: c.total }))} />
          <LowStock items={r.lowStock.slice(0, 6)} onRestock={(p) => setAdding({ type: 'purchase', product: p })} />
        </div>
      </>}
      <section className="card p-4"><div className="flex items-center justify-between"><h2 className="font-semibold">Recent transactions</h2><Link to="/transactions" className="flex min-h-[44px] items-center text-sm font-medium text-brand-700 hover:underline">View all</Link></div>
        {recent && (recent.items.length ? <TransactionList items={recent.items} onOpen={setOpenId} /> : <Empty title="No entries yet">Tap Speak and say what you bought or sold.</Empty>)}</section>
      {openId && <EntryDetail id={openId} onClose={() => setOpenId(null)} />}
      {adding && <EntryForm {...adding} onClose={() => setAdding(null)} />}
    </>
  );
}
