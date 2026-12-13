import { t } from '../i18n/translate.js';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Plus } from 'lucide-react';
import { api } from '../services/api.js';
import { fmtDate, money, newKey } from '../services/format.js';
import { useApp } from '../context/AppContext.jsx';
import TransactionList from '../components/TransactionList.jsx';
import { Empty, Modal, Notice, Pill, Spinner } from '../components/ui.jsx';

function CustomerDetail({ id, onClose }) {
  const { version, refresh, showToast } = useApp();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [form, setForm] = useState({ type: 'payment_received', amount: '', description: '' });
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);
  const [warn, setWarn] = useState(null);
  const [key, setKey] = useState(newKey);

  useEffect(() => {
    let live = true;
    api.getCustomer(id).then((r) => live && setData(r)).catch((e) => live && setError(e.message));
    return () => { live = false; };
  }, [id, version]);

  async function submit(e, force = false) {
    e?.preventDefault();
    setFormError(''); setWarn(null);
    const amount = Number(form.amount);
    if (!form.amount || !(amount > 0)) return setFormError('Enter an amount greater than zero.');
    setSaving(true);
    try {
      await api.createTransaction({ type: form.type, amount, description: form.description, customerName: data.customer.name, source: 'manual', idempotencyKey: key, force });
      setForm((f) => ({ ...f, amount: '', description: '' }));
      setKey(newKey());
      refresh();
      showToast(form.type === 'payment_received' ? 'Payment recorded' : 'Credit recorded');
    } catch (err) {
      if (err.code === 'OVERPAYMENT' || err.code === 'POSSIBLE_DUPLICATE') setWarn({ code: err.code, message: err.message });
      else setFormError(err.message);
    } finally { setSaving(false); }
  }

  if (error) return <Notice tone="error">{error}</Notice>;
  if (!data) return <div className="flex justify-center py-8"><Spinner /></div>;
  const c = data.customer;
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-3 gap-2 text-center">
        <div className="rounded-xl bg-ink-50 p-3"><p className="text-xs text-ink-700">Credit given</p><p className="font-bold">{money(c.totalCredit)}</p></div>
        <div className="rounded-xl bg-ink-50 p-3"><p className="text-xs text-ink-700">Paid back</p><p className="font-bold text-gain-600">{money(c.totalPaid)}</p></div>
        <div className="rounded-xl bg-due-100 p-3"><p className="text-xs text-ink-700">{c.balance < 0 ? 'Advance' : 'Owes'}</p><p className="font-bold text-due-600">{money(Math.abs(c.balance))}</p></div>
      </div>
      <form onSubmit={submit} className="rounded-xl bg-ink-50 p-3">
        <p className="mb-2 text-sm font-bold">{t('Record an entry for {name}', { name: c.name })}</p>
        <div className="grid grid-cols-2 gap-2">
          <select aria-label="Entry type" className="field" value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })}>
            <option value="payment_received">Payment received</option>
            <option value="credit">Credit given</option>
          </select>
          <input aria-label="Amount in rupees" className="field" type="number" min="0" step="0.01" placeholder="Amount" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} />
          <input aria-label="Description" className="field col-span-2" placeholder="Note (optional)" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
        </div>
        {c.balance > 0 && form.type === 'payment_received' && (
          <button type="button" className="mt-2 text-sm font-semibold underline" onClick={() => setForm((f) => ({ ...f, amount: String(c.balance) }))}>Settle in full ({money(c.balance)})</button>
        )}
        {formError && <p className="mt-2 text-sm font-semibold text-loss-600" role="alert">{formError}</p>}
        {warn && <div className="mt-2"><Notice tone="warn" title={warn.code === 'OVERPAYMENT' ? 'Payment is more than the balance' : 'Looks like a duplicate'} action={<button type="button" className="btn-ghost !py-1.5" onClick={() => submit(null, true)}>Save anyway</button>}>{warn.message}</Notice></div>}
        <div className="mt-2 flex items-center justify-between">
          <p className="text-xs text-ink-700">{t('Or say it: “Received 200 rupees from {name}”.', { name: c.name })}</p>
          <button className="btn-primary" disabled={saving}>{saving ? 'Saving…' : 'Save'}</button>
        </div>
      </form>
      <div>
        <h3 className="mb-1 font-bold">History</h3>
        {data.history.length === 0 ? <p className="text-sm text-ink-700">No entries yet.</p> : <TransactionList items={data.history} />}
      </div>
    </div>
  );
}

export default function Customers() {
  const { language, version, refresh, showToast } = useApp();
  const [items, setItems] = useState(null);
  const [error, setError] = useState('');
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [formError, setFormError] = useState('');
  const [openId, setOpenId] = useState(null);
  const [q, setQ] = useState('');
  const [owingOnly, setOwingOnly] = useState(false);

  useEffect(() => {
    let live = true;
    api.listCustomers().then((r) => live && (setItems(r.items), setError(''))).catch((e) => live && setError(e.message));
    return () => { live = false; };
  }, [version]);

  async function addCustomer(e) {
    e.preventDefault();
    setFormError('');
    if (!name.trim()) return setFormError('Enter the customer name.');
    try {
      await api.createCustomer({ name, phone });
      setAdding(false); setName(''); setPhone(''); refresh(); showToast('Customer added');
    } catch (err) { setFormError(err.message); }
  }

  const shown = items ? items.filter((c) => c.name.toLowerCase().includes(q.trim().toLowerCase()) && (!owingOnly || c.balance > 0)).sort((a, b) => b.balance - a.balance || a.name.localeCompare(b.name)) : null;
  const daysSince = (d) => Math.floor((Date.now() - new Date(d)) / 86400000);
  const owed = items ? items.reduce((s, c) => s + Math.max(0, c.balance), 0) : 0;

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Customers & credit</h1>
          {items && <p className="text-sm text-ink-700">Total outstanding: <b className="text-due-600">{money(owed)}</b></p>}
        </div>
        <button className="btn-primary" onClick={() => setAdding(true)}><Plus className="h-4 w-4" /> Add customer</button>
      </div>
      {error && <Notice tone="error">{error}</Notice>}
      {items && items.length > 0 && (
        <div className="card flex flex-wrap items-end gap-3 p-4">
          <div className="min-w-[12rem] flex-1"><label className="label" htmlFor="c-search">Search customers</label><input id="c-search" className="field" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Name" /></div>
          <label className="flex items-center gap-2 pb-2.5 text-sm font-semibold"><input type="checkbox" className="h-5 w-5 rounded" checked={owingOnly} onChange={(e) => setOwingOnly(e.target.checked)} /> Owing only</label>
        </div>
      )}
      <section className="card p-4">
        {!items && !error && <div className="flex justify-center py-10"><Spinner /></div>}
        {items && items.length === 0 && <Empty title="No customers yet">Customers are created automatically when you say a credit entry, like “Gave 200 rupees of groceries to Ramesh on credit”. <Link to="/sales" className="font-semibold underline">Record a sale</Link>.</Empty>}
        {shown && shown.length === 0 && items.length > 0 && <Empty title="No customers match">Clear the search or the “Owing only” filter.</Empty>}
        {shown && shown.length > 0 && (
          <ul className="divide-y divide-ink-100">
            {shown.map((c) => (
              <li key={c._id}>
                <button className="flex w-full items-center gap-3 py-3 text-left hover:bg-ink-50" onClick={() => setOpenId(c._id)}>
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-ink-100 font-bold text-ink-800">{c.name.slice(0, 1).toUpperCase()}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold" data-no-translate>{c.name}</span>
                    <span className="block text-xs text-ink-700">{c.balance > 0 ? (c.lastPayment ? `Last payment ${fmtDate(c.lastPayment, language)} (${daysSince(c.lastPayment)} days ago)` : 'No payment received yet') : c.lastActivity ? `Last activity ${fmtDate(c.lastActivity, language)}` : 'No activity yet'}{c.phone ? ` · ${c.phone}` : ''}</span>
                  </span>
                  {c.balance > 0 ? <Pill tone="due">Owes {money(c.balance)}</Pill> : c.balance < 0 ? <Pill tone="gain">Advance {money(-c.balance)}</Pill> : <Pill>Settled</Pill>}
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      {adding && (
        <Modal title="Add customer" onClose={() => setAdding(false)}>
          <form onSubmit={addCustomer} className="space-y-3">
            <div><label className="label" htmlFor="c-name">Name</label><input id="c-name" className="field" value={name} onChange={(e) => setName(e.target.value)} autoFocus /></div>
            <div><label className="label" htmlFor="c-phone">Phone (optional)</label><input id="c-phone" className="field" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} /></div>
            {formError && <p className="text-sm font-semibold text-loss-600" role="alert">{formError}</p>}
            <div className="flex justify-end gap-2"><button type="button" className="btn-ghost" onClick={() => setAdding(false)}>Cancel</button><button className="btn-primary">Add customer</button></div>
          </form>
        </Modal>
      )}
      {openId && <Modal title="Customer ledger" wide onClose={() => setOpenId(null)}><CustomerDetail id={openId} onClose={() => setOpenId(null)} /></Modal>}
    </>
  );
}
