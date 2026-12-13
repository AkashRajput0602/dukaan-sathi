import { useState } from 'react';
import { Plus } from 'lucide-react';
import { api } from '../services/api.js';
import { money } from '../services/format.js';
import { useLoad } from '../context/AppContext.jsx';
import TransactionList from '../components/TransactionList.jsx';
import EntryDetail from '../components/EntryDetail.jsx';
import EntryForm from '../components/EntryForm.jsx';
import { Empty, Loading, Notice, PageHead } from '../components/ui.jsx';

const TABS = [['', 'All'], ['purchases', 'Purchases'], ['sales', 'Sales'], ['expenses', 'Expenses'], ['adjustments', 'Adjustments'], ['payments', 'Payments']];
const PAGE = 50;

/** Purchases, sales, expenses, or every entry with type tabs. */
export default function Ledger({ group, title, add }) {
  const [tab, setTab] = useState('');
  const [f, setF] = useState({ q: '', from: '', to: '', status: '' });
  const [limit, setLimit] = useState(PAGE);
  const [openId, setOpenId] = useState(null), [adding, setAdding] = useState(null);
  const active = group ?? tab;
  const { data, error, loading } = useLoad(() => api.listTransactions({ ...f, group: active, limit }), [active, f, limit]);
  const set = (k) => (e) => { setF((x) => ({ ...x, [k]: e.target.value })); setLimit(PAGE); };
  const adds = add ? [add] : [['purchase', 'Add purchase'], ['sale', 'Record sale'], ['expense', 'Add expense']];
  return (
    <>
      <PageHead title={title}>{adds.map(([type, label], i) => <button key={type} className={i === 0 ? 'btn-primary' : 'btn-ghost'} onClick={() => setAdding(type)}><Plus className="h-4 w-4" /><span>{label}</span></button>)}</PageHead>
      {!group && <div className="flex flex-wrap gap-2" role="group" aria-label="Entry type">{TABS.map(([k, label]) => <button key={k} aria-pressed={tab === k} className={`chip ${tab === k ? 'chip-on' : ''}`} onClick={() => { setTab(k); setLimit(PAGE); }}>{label}</button>)}</div>}
      <div className="card grid grid-cols-2 items-end gap-3 p-4 sm:grid-cols-4">
        <div className="col-span-2 sm:col-span-1"><label className="label" htmlFor="l-q">Search</label><input id="l-q" type="search" className="field" placeholder="Product, customer or note" value={f.q} onChange={set('q')} /></div>
        <div><label className="label" htmlFor="l-from">From</label><input id="l-from" type="date" className="field" value={f.from} onChange={set('from')} /></div>
        <div><label className="label" htmlFor="l-to">To</label><input id="l-to" type="date" className="field" value={f.to} onChange={set('to')} /></div>
        <label className="col-span-2 flex min-h-[44px] items-center gap-2 text-sm sm:col-span-1"><input type="checkbox" className="h-5 w-5" checked={f.status === 'all'} onChange={(e) => { setF((x) => ({ ...x, status: e.target.checked ? 'all' : '' })); }} /><span>Show replaced and cancelled</span></label>
      </div>
      {error && <Notice tone="error">{error}</Notice>}
      <section className={`card px-4 py-2 ${loading && data ? 'opacity-60' : ''}`}>
        {!data ? !error && <Loading /> : data.items.length === 0 ? <Empty title="No entries found">Add one here, or tap Speak and say it.</Empty> : <>
          <p className="flex justify-between border-b border-ink-100 py-2 text-sm text-ink-700"><span><b data-no-translate>{data.total}</b> <span>entries</span></span>{group && f.status !== 'all' && <span><span>Total</span> <b className="text-ink-950" data-no-translate>{money(data.totalAmount)}</b></span>}</p>
          <TransactionList items={data.items} onOpen={setOpenId} />
          {data.items.length < data.total && limit < 500 && <div className="py-3 text-center"><button className="btn-ghost" onClick={() => setLimit((l) => l + PAGE)}>Show more</button></div>}
        </>}
      </section>
      {openId && <EntryDetail id={openId} onClose={() => setOpenId(null)} />}
      {adding && <EntryForm type={adding} onClose={() => setAdding(null)} />}
    </>
  );
}
