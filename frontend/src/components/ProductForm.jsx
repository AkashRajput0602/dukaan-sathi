import { useState } from 'react';
import { api } from '../services/api.js';
import { CATEGORIES, UNITS } from '../services/catalog.js';
import { useApp } from '../context/AppContext.jsx';
import { Field, Modal, Notice } from './ui.jsx';

/** Create or edit. `draft` pre-fills a new product from a barcode lookup, which the owner must review. */
export default function ProductForm({ product, draft, onClose }) {
  const { refresh, showToast } = useApp();
  const src = product ?? draft ?? {};
  const [f, setF] = useState({ name: src.name ?? '', brand: src.brand ?? '', category: src.category ?? 'Other', baseUnit: src.baseUnit ?? 'kg', packDescription: src.packDescription ?? '', sellingPrice: src.sellingPrice ?? '', reorderThreshold: src.reorderThreshold || '', aliases: (product?.aliases ?? []).join(', '), barcode: draft?.barcode ?? '', packUnit: src.packaging?.[0]?.unit ?? '', packQty: src.packaging?.[0]?.quantity ?? '' });
  const [error, setError] = useState(''), [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }));
  async function submit(e) {
    e.preventDefault(); setBusy(true); setError('');
    const { packUnit, packQty, barcode, ...rest } = f;
    const body = { ...rest, packaging: packUnit && packQty ? [{ unit: packUnit, quantity: packQty }] : [] };
    try {
      if (product) { await api.updateProduct(product._id, body); if (barcode.trim()) await api.linkBarcode(product._id, { barcode }); } else await api.createProduct({ ...body, barcode: barcode.trim() || undefined, barcodeSource: draft?.source, imageUrl: draft?.imageUrl });
      refresh(); showToast(product ? 'Product updated' : 'Product added'); onClose();
    } catch (err) { setError(err.message); setBusy(false); }
  }
  return (
    <Modal wide title={product ? 'Edit product' : 'Add product'} onClose={onClose}>
      <form className="space-y-4" onSubmit={submit}>
        {draft?.source && <Notice tone="warn">These details come from Open Food Facts, a public catalogue. Please check them before saving.</Notice>}
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Name" id="p-name"><input id="p-name" required maxLength={120} className="field" value={f.name} onChange={set('name')} /></Field>
          <Field label="Brand (optional)" id="p-brand"><input id="p-brand" maxLength={80} className="field" value={f.brand} onChange={set('brand')} /></Field>
          <Field label="Category" id="p-cat"><select id="p-cat" className="field" value={f.category} onChange={set('category')}>{[...new Set([...CATEGORIES, f.category])].map((c) => <option key={c} value={c}>{c}</option>)}</select></Field>
          <Field label="Count stock in" id="p-unit"><select id="p-unit" className="field" value={f.baseUnit} onChange={set('baseUnit')}>{UNITS.map((u) => <option key={u} value={u}>{u}</option>)}</select></Field>
          <Field label="Selling price for one unit" id="p-price"><input id="p-price" type="number" min="0" step="any" className="field" value={f.sellingPrice} onChange={set('sellingPrice')} /></Field>
          <Field label="Low-stock level" id="p-low" hint="You are warned when stock falls below this."><input id="p-low" type="number" min="0" step="any" className="field" value={f.reorderThreshold} onChange={set('reorderThreshold')} /></Field>
          <Field label="Barcode (optional)" id="p-code"><input id="p-code" inputMode="numeric" className="field" value={f.barcode} onChange={set('barcode')} /></Field>
          <Field label="Pack size (optional)" id="p-pack" hint="For example: 1 box holds 24."><div className="flex items-center gap-2"><span className="text-sm">1</span><select aria-label="Pack unit" className="field" value={f.packUnit} onChange={set('packUnit')}><option value="">None</option>{['box', 'bundle', 'packet', 'dozen'].filter((u) => u !== f.baseUnit).map((u) => <option key={u} value={u}>{u}</option>)}</select><span className="text-sm">=</span><input id="p-pack" type="number" min="0.001" step="any" className="field" value={f.packQty} onChange={set('packQty')} /></div></Field>
          <div className="sm:col-span-2"><Field label="Other names you say for it (optional)" id="p-alias" hint="Separate with commas. The voice assistant listens for these too."><input id="p-alias" className="field" value={f.aliases} onChange={set('aliases')} /></Field></div>
        </div>
        {error && <Notice tone="error">{error}</Notice>}
        <div className="flex justify-end gap-2"><button type="button" className="btn-ghost" onClick={onClose}>Cancel</button><button className="btn-primary" disabled={busy}>{busy ? 'Saving…' : 'Save'}</button></div>
      </form>
    </Modal>
  );
}
