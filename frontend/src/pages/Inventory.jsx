import { useRef, useState } from 'react';
import { Barcode, Download, Plus, Upload } from 'lucide-react';
import { api } from '../services/api.js';
import { STOCK_META } from '../services/catalog.js';
import { dayOf, downloadCsv, money, newKey, parseCsv, qty } from '../services/format.js';
import { useApp, useLoad } from '../context/AppContext.jsx';
import { Empty, Field, Loading, Modal, Notice, PageHead, Pill, ProductName } from '../components/ui.jsx';
import ProductDetail from '../components/ProductDetail.jsx';
import ProductForm from '../components/ProductForm.jsx';

const CSV = ['name', 'unit', 'category', 'brand', 'barcode', 'quantity', 'purchaseCost', 'sellingPrice', 'reorderThreshold'];

function BarcodeLookup({ onClose, onFound, onNew }) {
  const [code, setCode] = useState(''), [error, setError] = useState(''), [busy, setBusy] = useState(false);
  const look = async (e) => {
    e.preventDefault(); setBusy(true); setError('');
    try {
      const r = await api.barcode(code.trim());
      if (r.product) onFound(r.product._id); else onNew({ ...(r.suggestion ?? {}), barcode: r.barcode });
    } catch (err) { setError(err.message); setBusy(false); }
  };
  return (
    <Modal title="Find by barcode" onClose={onClose}>
      <form className="space-y-3" onSubmit={look}>
        <Field label="Barcode" id="b-code" hint="Type the digits under the bars, or use a USB scanner. The phone app scans with its camera."><input id="b-code" required inputMode="numeric" className="field" value={code} onChange={(e) => setCode(e.target.value)} /></Field>
        {error && <Notice tone="error">{error}</Notice>}
        <button className="btn-primary w-full" disabled={busy}>{busy ? 'Looking…' : 'Find'}</button>
      </form>
    </Modal>
  );
}

/** Stock count for many products at once. Every changed row is saved as its own adjustment in the ledger. */
function BulkCount({ items, onClose }) {
  const { refresh, showToast } = useApp();
  const [v, setV] = useState({}), [errors, setErrors] = useState({}), [busy, setBusy] = useState(false);
  const keys = useRef({});
  const changed = items.filter((p) => v[p._id] !== undefined && v[p._id] !== '' && Number(v[p._id]) !== p.stock.qty);
  const save = async () => {
    setBusy(true);
    const bad = {};
    let ok = 0;
    for (const p of changed) {
      try {
        await api.createTransaction({ type: 'adjustment', items: [{ productId: p._id, countedQuantity: v[p._id], unit: p.baseUnit }], description: 'Stock count', idempotencyKey: (keys.current[p._id + v[p._id]] ??= newKey()), force: true });
        ok += 1;
      } catch (e) { bad[p._id] = e.message; }
    }
    setErrors(bad); setBusy(false); refresh();
    if (ok) showToast('Stock updated');
    if (!Object.keys(bad).length) onClose();
  };
  return (
    <Modal wide title="Count stock" onClose={onClose}>
      <p className="mb-3 text-sm text-ink-700">Enter what you counted. Products you leave empty do not change.</p>
      <ul className="max-h-[55vh] divide-y divide-ink-100 overflow-auto">{items.map((p) => (
        <li key={p._id} className="flex items-center gap-3 py-2">
          <div className="min-w-0 flex-1"><ProductName p={p} /><p className="text-xs text-ink-700"><span>Recorded</span> <span data-no-translate>{qty(p.stock.qty, p.baseUnit)}</span></p>{errors[p._id] && <p className="text-xs text-loss-600">{errors[p._id]}</p>}</div>
          <input type="number" min="0" step="any" aria-label={`Counted ${p.name}`} className="field !w-28" value={v[p._id] ?? ''} onChange={(e) => setV((x) => ({ ...x, [p._id]: e.target.value }))} /><span className="w-14 text-sm">{p.baseUnit}</span>
        </li>))}
      </ul>
      <div className="mt-4 flex justify-end gap-2"><button className="btn-ghost" onClick={onClose}>Cancel</button><button className="btn-primary" disabled={busy || !changed.length} onClick={save}><span>{busy ? 'Saving…' : 'Save count'}</span>{changed.length > 0 && <span data-no-translate>({changed.length})</span>}</button></div>
    </Modal>
  );
}

function ImportCsv({ onClose }) {
  const { refresh } = useApp();
  const [rows, setRows] = useState(null), [result, setResult] = useState(null), [error, setError] = useState(''), [busy, setBusy] = useState(false);
  const read = async (e) => {
    setError(''); setResult(null); setRows(null);
    const file = e.target.files[0];
    if (!file) return;
    const [head = [], ...body] = parseCsv(await file.text());
    const col = Object.fromEntries(CSV.map((k) => [k, head.findIndex((h) => h.toLowerCase().replace(/[\s_]/g, '') === k.toLowerCase())]));
    if (col.name < 0 || col.unit < 0) { setError('The file needs at least the columns "name" and "unit".'); return; }
    setRows(body.slice(0, 500).map((r) => Object.fromEntries(CSV.map((k) => [k, col[k] >= 0 ? r[col[k]] ?? '' : '']))));
  };
  const send = async () => { setBusy(true); try { setResult(await api.importProducts(rows)); setRows(null); refresh(); } catch (e) { setError(e.message); } finally { setBusy(false); } };
  return (
    <Modal wide title="Import products" onClose={onClose}>
      <div className="space-y-3">
        <p className="text-sm text-ink-700">Use a CSV file with one product per row, up to 500 rows. Quantity becomes opening stock.</p>
        <div className="flex flex-wrap items-center gap-3"><input type="file" accept=".csv,text/csv" aria-label="CSV file" onChange={read} className="text-sm" /><button className="btn-ghost" onClick={() => downloadCsv('dukaan-saathi-example.csv', CSV, [['Rice', 'kg', 'Grains', '', '', 50, 48, 60, 10]])}>Download an example</button></div>
        {rows && <>
          <div className="max-h-64 overflow-auto"><table className="w-full"><thead><tr>{CSV.map((k) => <th key={k} className="th" data-no-translate>{k}</th>)}</tr></thead><tbody data-no-translate className="divide-y divide-ink-100">{rows.slice(0, 20).map((r, i) => <tr key={i}>{CSV.map((k) => <td key={k} className="td whitespace-nowrap">{r[k]}</td>)}</tr>)}</tbody></table></div>
          <button className="btn-primary" disabled={busy || !rows.length} onClick={send}><span>{busy ? 'Saving…' : 'Import'}</span><span data-no-translate>({rows.length})</span></button>
        </>}
        {result && <Notice tone={result.created === result.results.length ? 'ok' : 'warn'}><span>Products added:</span> <b data-no-translate>{result.created} / {result.results.length}</b><ul className="mt-1">{result.results.filter((r) => !r.ok).slice(0, 10).map((r) => <li key={r.row} data-no-translate>{r.row}: {r.message}</li>)}</ul></Notice>}
        {error && <Notice tone="error">{error}</Notice>}
      </div>
    </Modal>
  );
}

export default function Inventory() {
  const [f, setF] = useState({ q: '', category: '', status: '' });
  const { data, error, loading } = useLoad(() => api.products(f), [f]);
  const [openId, setOpenId] = useState(null), [dialog, setDialog] = useState(null), [draft, setDraft] = useState(null);
  const items = data?.items ?? [];
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }));
  const exportCsv = () => downloadCsv(`inventory-${dayOf()}.csv`, CSV, items.map((p) => [p.name, p.baseUnit, p.category, p.brand, p.barcodes[0]?.barcode, p.stock.qty, p.stock.avgCost == null ? '' : Math.round(p.stock.avgCost * 100) / 100, p.sellingPrice, p.reorderThreshold]));
  return (
    <>
      <PageHead title="Inventory">
        <button className="btn-primary" onClick={() => setDraft({})}><Plus className="h-4 w-4" /><span>Add product</span></button>
        <button className="btn-ghost" onClick={() => setDialog('code')}><Barcode className="h-4 w-4" /><span>Barcode</span></button>
        <button className="btn-ghost" onClick={() => setDialog('count')} disabled={!items.length}>Count stock</button>
        <button className="btn-ghost" onClick={() => setDialog('import')}><Upload className="h-4 w-4" /><span>Import</span></button>
        <button className="btn-ghost" onClick={exportCsv} disabled={!items.length}><Download className="h-4 w-4" /><span>Export</span></button>
      </PageHead>
      <div className="card grid gap-3 p-4 sm:grid-cols-3">
        <Field label="Search" id="i-q"><input id="i-q" type="search" className="field" placeholder="Name or barcode" value={f.q} onChange={set('q')} /></Field>
        <Field label="Category" id="i-c"><select id="i-c" className="field" value={f.category} onChange={set('category')}><option value="">All</option>{data?.categories.map((c) => <option key={c} value={c}>{c}</option>)}</select></Field>
        <Field label="Stock" id="i-s"><select id="i-s" className="field" value={f.status} onChange={set('status')}><option value="">All</option><option value="low">Low or out of stock</option><option value="out">Out of stock</option></select></Field>
      </div>
      {error && <Notice tone="error">{error}</Notice>}
      <section className={`card overflow-x-auto ${loading && data ? 'opacity-60' : ''}`}>
        {!data ? !error && <Loading /> : items.length === 0 ? <Empty title="No products found">Add a product, or tap Speak and say what you bought.</Empty> : (
          <table className="w-full">
            <thead className="border-b border-ink-100"><tr><th className="th">Product</th><th className="th hidden md:table-cell">Category</th><th className="th num">In stock</th><th className="th num hidden sm:table-cell">Average cost</th><th className="th num hidden sm:table-cell">Selling price</th><th className="th num hidden md:table-cell">Stock value</th><th className="th">Status</th></tr></thead>
            <tbody className="divide-y divide-ink-100">{items.map((p) => (
              <tr key={p._id} className="cursor-pointer hover:bg-ink-50" onClick={() => setOpenId(p._id)}>
                <td className="td"><button className="min-h-[36px] text-left hover:underline"><ProductName p={p} /></button></td>
                <td className="td hidden md:table-cell">{p.category}</td><td className="td num font-semibold" data-no-translate>{qty(p.stock.qty, p.baseUnit)}</td>
                <td className="td num hidden sm:table-cell" data-no-translate>{money(p.stock.avgCost)}</td><td className="td num hidden sm:table-cell" data-no-translate>{money(p.sellingPrice)}</td><td className="td num hidden md:table-cell" data-no-translate>{money(p.stock.value)}</td>
                <td className="td whitespace-nowrap"><Pill tone={STOCK_META[p.status].tone}>{STOCK_META[p.status].label}</Pill></td>
              </tr>))}
            </tbody>
          </table>
        )}
      </section>
      {openId && <ProductDetail id={openId} onClose={() => setOpenId(null)} />}
      {draft && <ProductForm draft={draft} onClose={() => setDraft(null)} />}
      {dialog === 'code' && <BarcodeLookup onClose={() => setDialog(null)} onFound={(id) => { setDialog(null); setOpenId(id); }} onNew={(d) => { setDialog(null); setDraft(d); }} />}
      {dialog === 'count' && <BulkCount items={items} onClose={() => setDialog(null)} />}
      {dialog === 'import' && <ImportCsv onClose={() => setDialog(null)} />}
    </>
  );
}
