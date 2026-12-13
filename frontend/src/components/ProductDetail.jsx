import { useState } from 'react';
import { api } from '../services/api.js';
import { STOCK_META, TYPE_META } from '../services/catalog.js';
import { fmtDate, money, qty } from '../services/format.js';
import { useApp, useLoad } from '../context/AppContext.jsx';
import { Loading, Modal, Notice, Pill } from './ui.jsx';
import EntryForm from './EntryForm.jsx';
import ProductForm from './ProductForm.jsx';

const Fact = ({ label, children }) => <div className="rounded-lg bg-ink-50 p-3"><p className="text-xs text-ink-700">{label}</p><p className="font-bold" data-no-translate>{children}</p></div>;

export default function ProductDetail({ id, onClose }) {
  const { language, refresh, showToast } = useApp();
  const { data, error } = useLoad(() => Promise.all([api.product(id), api.productHistory(id)]), [id]);
  const [mode, setMode] = useState(null), [problem, setProblem] = useState('');
  const p = data?.[0].product;
  if (mode === 'edit') return <ProductForm product={p} onClose={() => setMode(null)} />;
  if (mode) return <EntryForm type={mode} product={p} onClose={() => setMode(null)} />;
  const archive = () => api.updateProduct(id, { active: false }).then(() => { refresh(); showToast('Product archived'); onClose(); }).catch((e) => setProblem(e.message));
  const per = (v) => (v == null ? '—' : `${money(v)} / ${p.baseUnit}`);
  return (
    <Modal wide title="Product" onClose={onClose}>
      {error && <Notice tone="error">{error}</Notice>}
      {!p ? !error && <Loading /> : (
        <div className="space-y-4">
          <div className="flex items-start justify-between gap-3"><div data-no-translate><p className="text-xl font-bold">{p.displayName}</p><p className="text-sm text-ink-700">{[p.displayName !== p.name && p.name, p.brand, p.packDescription].filter(Boolean).join(' · ')}</p></div>{p.status && <Pill tone={STOCK_META[p.status].tone}>{STOCK_META[p.status].label}</Pill>}</div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4"><Fact label="In stock">{qty(p.stock.qty, p.baseUnit)}</Fact><Fact label="Average cost">{per(p.stock.avgCost)}</Fact><Fact label="Stock value">{money(p.stock.value)}</Fact><Fact label="Selling price">{per(p.sellingPrice)}</Fact></div>
          {p.stock.qty > 0 && p.stock.knownQty < p.stock.qty && <Notice tone="warn">Some of this stock came in without a price, so its value is incomplete.</Notice>}
          <div className="flex flex-wrap gap-2"><button className="btn-primary" onClick={() => setMode('purchase')}>Add purchase</button><button className="btn-ghost" onClick={() => setMode('sale')}>Record sale</button><button className="btn-ghost" onClick={() => setMode('adjustment')}>Change stock</button><button className="btn-ghost" onClick={() => setMode('edit')}>Edit product</button></div>
          {p.barcodes.length > 0 && <p className="text-sm text-ink-700"><span>Barcode</span> <span data-no-translate>{p.barcodes.map((b) => b.barcode).join(', ')}</span></p>}
          <section><h3 className="mb-1 font-semibold">Stock history</h3>
            <div className="max-h-72 overflow-auto"><table className="w-full"><thead><tr><th className="th">Date</th><th className="th">What happened</th><th className="th num">Change</th><th className="th num">Cost</th></tr></thead>
              <tbody className="divide-y divide-ink-100">{data[1].items.map((m) => <tr key={m._id} className={m.voided ? 'text-ink-700 line-through' : ''}><td className="td whitespace-nowrap" data-no-translate>{fmtDate(m.date, language)}</td><td className="td">{TYPE_META[m.movementType]?.label ?? 'Undone'}</td><td className="td num font-semibold" data-no-translate>{m.quantity > 0 ? '+' : ''}{qty(m.quantity, p.baseUnit)}</td><td className="td num" data-no-translate>{m.totalCost == null ? '—' : money(Math.abs(m.totalCost))}</td></tr>)}</tbody></table>
              {data[1].items.length === 0 && <p className="py-6 text-center text-sm text-ink-700">No stock has moved yet.</p>}</div></section>
          {problem && <Notice tone="error">{problem}</Notice>}
          {p.active && <button className="min-h-[44px] text-sm font-medium text-loss-600 hover:underline" onClick={archive}>Archive this product</button>}
        </div>
      )}
    </Modal>
  );
}
