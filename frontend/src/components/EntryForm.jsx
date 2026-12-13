import { useEffect, useRef, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { api } from '../services/api.js';
import { EXPENSE_CATEGORIES, PAYMENTS, unitsFor } from '../services/catalog.js';
import { dayOf, money, newKey, qty } from '../services/format.js';
import { useApp } from '../context/AppContext.jsx';
import { Field, Modal, Notice } from './ui.jsx';

const blank = (p) => ({ productId: p?._id ?? '', quantity: '', unit: p?.baseUnit ?? '', basis: 'unit', price: '' });
const fromItem = (i) => ({ productId: String(i.productId), quantity: String(i.quantity), unit: i.unit, basis: i.priceBasis ?? 'unit', price: String((i.priceBasis === 'total' ? i.totalAmount : i.unitPrice) ?? '') });
const STOCK_TYPES = ['adjustment', 'damaged', 'expired', 'opening_stock'];
const TITLES = { purchase: 'Add purchase', sale: 'Record sale', expense: 'Add expense' };

/** New entry, or a correction of `entry`. The server computes totals, stock and cost; the total shown here is a preview. */
export default function EntryForm({ type: initial, entry, product, onClose }) {
  const { refresh, showToast } = useApp();
  const [type, setType] = useState(entry?.type ?? initial);
  const [products, setProducts] = useState(product ? [product] : []);
  const [lines, setLines] = useState(entry ? entry.items.map(fromItem) : ['expense', 'payment_received'].includes(initial) ? [] : [blank(product)]);
  const [f, setF] = useState({ amount: entry && !entry.items.length ? String(entry.amount ?? '') : '', expenseCategory: entry?.expenseCategory ?? '', customerName: entry?.customerName ?? '', supplier: entry?.supplier ?? '', paymentMethod: entry ? entry.paymentMethod ?? '' : 'cash', description: entry?.description ?? '', date: dayOf(entry?.date) });
  const [error, setError] = useState(''), [warn, setWarn] = useState(null), [saving, setSaving] = useState(false);
  const key = useRef(newKey());
  useEffect(() => { api.products().then((r) => setProducts(r.items)).catch((e) => setError(e.message)); }, []);

  const isStock = STOCK_TYPES.includes(type), isSale = type === 'sale' || type === 'credit', noPrice = ['adjustment', 'damaged', 'expired'].includes(type);
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }));
  const line = (n, patch) => setLines((l) => l.map((x, i) => (i === n ? { ...x, ...patch } : x)));
  const pick = (n, id) => { const p = products.find((x) => x._id === id); line(n, { productId: id, unit: p?.baseUnit ?? '', ...(isSale && p?.sellingPrice != null ? { price: String(p.sellingPrice), basis: 'unit' } : {}) }); };
  const lineTotal = (l) => (l.price === '' ? 0 : l.basis === 'total' ? Number(l.price) : Math.round(Number(l.price) * Number(l.quantity || 0) * 100) / 100);

  async function save(opts = {}) {
    setError(''); setWarn(null);
    const items = lines.map((l) => ({ productId: l.productId || undefined, unit: l.unit || undefined, ...(type === 'adjustment' ? { countedQuantity: l.quantity } : { quantity: l.quantity }), ...(noPrice || l.price === '' ? {} : l.basis === 'total' ? { totalAmount: l.price } : { unitPrice: l.price }) }));
    const body = { ...f, type, items: items.length ? items : undefined, amount: items.length ? undefined : f.amount, source: 'manual', idempotencyKey: key.current, ...opts };
    if (f.date === dayOf(entry?.date)) delete body.date; // unchanged day: keep the exact time
    setSaving(true);
    try {
      if (entry) await api.correct(entry._id, body); else await api.createTransaction(body);
      refresh(); showToast(entry ? 'Correction saved' : 'Entry saved'); onClose(true);
    } catch (e) {
      if (['POSSIBLE_DUPLICATE', 'OVERPAYMENT'].includes(e.code)) setWarn({ message: e.message, label: 'Save anyway', opts: { ...opts, force: true } });
      else if (e.code === 'INSUFFICIENT_STOCK' && isSale && !entry) setWarn({ message: e.message, label: 'Adjust stock and sell', opts: { ...opts, onShortage: 'adjust' } });
      else setError(e.message);
      setSaving(false);
    }
  }

  return (
    <Modal wide={lines.length > 0} title={entry ? 'Correct this entry' : TITLES[initial] ?? 'Change stock'} onClose={() => onClose(false)}>
      <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); save(); }}>
        {entry && <p className="text-sm text-ink-700">The old entry stays in the history. Stock and profit are worked out again.</p>}
        {isStock && !entry && <Field label="What happened?" id="e-type"><select id="e-type" className="field" value={type} onChange={(e) => setType(e.target.value)}><option value="adjustment">I counted the stock</option><option value="damaged">Damaged</option><option value="expired">Expired</option><option value="opening_stock">Opening stock</option></select></Field>}
        {initial === 'sale' && !entry && <label className="flex min-h-[44px] items-center gap-3 text-sm font-medium"><input type="checkbox" className="h-5 w-5" checked={type === 'credit'} onChange={(e) => setType(e.target.checked ? 'credit' : 'sale')} /><span>Customer will pay later (credit)</span></label>}

        {lines.map((l, n) => {
          const p = products.find((x) => x._id === l.productId);
          const units = [...new Set([...(l.unit ? [l.unit] : []), ...(p ? unitsFor(p) : [])])];
          return (
            <fieldset key={n} className="rounded-lg bg-ink-50 p-3">
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-6">
                <div className="col-span-2 sm:col-span-3"><Field label="Product" id={`e-p${n}`}><select id={`e-p${n}`} data-no-translate required className="field" value={l.productId} disabled={Boolean(entry)} onChange={(e) => pick(n, e.target.value)}><option value="" />{products.map((x) => <option key={x._id} value={x._id}>{x.displayName && x.displayName !== x.name ? `${x.name} (${x.displayName})` : x.name}</option>)}</select></Field></div>
                <Field label={type === 'adjustment' ? 'Counted' : 'Quantity'} id={`e-q${n}`}><input id={`e-q${n}`} required type="number" step="any" min="0" inputMode="decimal" className="field" value={l.quantity} onChange={(e) => line(n, { quantity: e.target.value })} /></Field>
                <div className="sm:col-span-2"><Field label="Unit" id={`e-u${n}`}><select id={`e-u${n}`} className="field" value={l.unit} onChange={(e) => line(n, { unit: e.target.value })}>{units.map((u) => <option key={u} value={u}>{u}</option>)}</select></Field></div>
                {!noPrice && <div className="sm:col-span-3"><Field label={isSale ? 'Price' : 'Cost'} id={`e-r${n}`}><input id={`e-r${n}`} required={isSale} type="number" step="any" min="0" inputMode="decimal" className="field" value={l.price} onChange={(e) => line(n, { price: e.target.value })} /></Field></div>}
                {!noPrice && <div className="sm:col-span-3"><Field label="This price is for" id={`e-b${n}`}><select id={`e-b${n}`} className="field" value={l.basis} onChange={(e) => line(n, { basis: e.target.value })}><option value="unit">One unit</option><option value="total">The whole quantity</option></select></Field></div>}
              </div>
              <div className="mt-2 flex items-center justify-between gap-2 text-xs text-ink-700">
                <p>{p && <><span>In stock</span> <b data-no-translate>{qty(p.stock.qty, p.baseUnit)}</b></>} {!noPrice && !isSale && l.productId && l.price === '' && <span>Leave the cost empty if you do not know it.</span>}</p>
                {!entry && lines.length > 1 && <button type="button" className="flex min-h-[36px] items-center gap-1 text-loss-600" onClick={() => setLines((x) => x.filter((_, i) => i !== n))}><Trash2 className="h-4 w-4" /><span>Remove</span></button>}
              </div>
            </fieldset>
          );
        })}
        {lines.length > 0 && <div className="flex items-center justify-between">{entry ? <span /> : <button type="button" className="btn-ghost" onClick={() => setLines((l) => [...l, blank()])}><Plus className="h-4 w-4" /><span>Another product</span></button>}{!noPrice && <p className="text-sm"><span>Total</span> <b className="ml-1 text-lg" data-no-translate>{money(lines.reduce((s, l) => s + lineTotal(l), 0))}</b></p>}</div>}

        <div className="grid gap-3 sm:grid-cols-2">
          {lines.length === 0 && <Field label="Amount" id="e-amt"><input id="e-amt" required type="number" step="0.01" min="0.01" inputMode="decimal" className="field" value={f.amount} onChange={set('amount')} /></Field>}
          {type === 'expense' && <Field label="Category" id="e-cat"><select id="e-cat" required className="field" value={f.expenseCategory} onChange={set('expenseCategory')}><option value="">Choose…</option>{EXPENSE_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}</select></Field>}
          {(isSale || type === 'payment_received') && <Field label={type === 'sale' ? 'Customer (optional)' : 'Customer'} id="e-cust"><input id="e-cust" required={type !== 'sale'} maxLength={80} className="field" value={f.customerName} onChange={set('customerName')} /></Field>}
          {type === 'purchase' && <Field label="Supplier (optional)" id="e-sup"><input id="e-sup" maxLength={80} className="field" value={f.supplier} onChange={set('supplier')} /></Field>}
          {['purchase', 'sale', 'expense'].includes(type) && <Field label="Payment" id="e-pay"><select id="e-pay" className="field" value={f.paymentMethod} onChange={set('paymentMethod')}><option value="">Not recorded</option>{Object.entries(PAYMENTS).filter(([k]) => k !== 'credit' || type === 'purchase').map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></Field>}
          <Field label="Date" id="e-date"><input id="e-date" type="date" required max={dayOf()} className="field" value={f.date} onChange={set('date')} /></Field>
          <Field label="Note (optional)" id="e-note"><input id="e-note" maxLength={300} className="field" value={f.description} onChange={set('description')} /></Field>
        </div>
        {error && <Notice tone="error">{error}</Notice>}
        {warn && <Notice tone="warn" action={<button type="button" className="btn-ghost" onClick={() => save(warn.opts)}>{warn.label}</button>}>{warn.message}</Notice>}
        <div className="flex justify-end gap-2"><button type="button" className="btn-ghost" onClick={() => onClose(false)}>Cancel</button><button className="btn-primary" disabled={saving}>{saving ? 'Saving…' : 'Save'}</button></div>
      </form>
    </Modal>
  );
}
