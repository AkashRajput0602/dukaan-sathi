import { useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { api } from '../services/api.js';
import { useApp, useLoad } from '../context/AppContext.jsx';
import { Field, Loading, Notice } from '../components/ui.jsx';

export const SHOP_TYPES = ['Kirana', 'Vegetables and fruit', 'Dairy', 'Medical', 'Stationery', 'Clothing', 'Hardware', 'Other'];
export const ZONES = ['Asia/Kolkata', 'Asia/Dubai', 'Asia/Kathmandu', 'Asia/Dhaka', 'Asia/Colombo', 'Asia/Singapore', 'Europe/London', 'America/New_York'];
export const CURRENCIES = ['INR', 'AED', 'NPR', 'BDT', 'LKR', 'SGD', 'GBP', 'USD'];

/** First-run setup. Each step can be skipped, and nothing here is needed to start using the assistant. */
export default function Welcome() {
  const { business, saveBusiness, refresh } = useApp();
  const go = useNavigate();
  const [step, setStep] = useState(1);
  const [f, setF] = useState(null);
  const [rows, setRows] = useState({});
  const [error, setError] = useState(''), [busy, setBusy] = useState(false);
  const { data } = useLoad(() => (business ? api.suggestions() : Promise.resolve(null)), [business?._id, business?.language]);
  if (business === undefined) return <Loading />;
  if (!business) return <Navigate to="/signin" replace />;
  const v = f ?? { category: business.category, currency: business.currency, timezone: business.timezone };
  const attempt = async (fn) => { setBusy(true); setError(''); try { await fn(); } catch (e) { setError(e.message); } finally { setBusy(false); } };
  const finish = () => attempt(async () => { await saveBusiness({ onboarded: true }); refresh(); go('/overview'); });
  const set = (k, patch) => setRows((r) => ({ ...r, [k]: { ...r[k], ...patch } }));
  const chosen = data?.items.filter((i) => rows[i.key]?.on) ?? [];
  const addStock = () => attempt(async () => {
    const r = await api.importProducts(chosen.map((i) => ({ name: i.name, unit: i.baseUnit, category: i.category, quantity: rows[i.key].qty, purchaseCost: rows[i.key].cost })));
    const bad = r.results.filter((x) => !x.ok);
    if (bad.length && bad.some((b) => !/already exists/.test(b.message))) throw new Error(bad[0].message);
    await saveBusiness({ onboarded: true }); refresh(); go('/overview');
  });
  return (
    <main className="mx-auto max-w-2xl space-y-4 p-4 py-8">
      <h1 className="text-2xl font-bold">{step === 1 ? 'About your shop' : 'What is in your shop now?'}</h1>
      {step === 1 ? (
        <form className="card space-y-4 p-5" onSubmit={(e) => { e.preventDefault(); attempt(async () => { await saveBusiness(v); setStep(2); }); }}>
          <Field label="Type of shop" id="w-cat"><select id="w-cat" className="field" value={v.category} onChange={(e) => setF({ ...v, category: e.target.value })}>{SHOP_TYPES.map((c) => <option key={c} value={c}>{c}</option>)}</select></Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Currency" id="w-cur"><select id="w-cur" className="field" value={v.currency} onChange={(e) => setF({ ...v, currency: e.target.value })}>{CURRENCIES.map((c) => <option key={c}>{c}</option>)}</select></Field>
            <Field label="Time zone" id="w-tz" hint="Decides when a new day starts in your reports."><select id="w-tz" className="field" value={v.timezone} onChange={(e) => setF({ ...v, timezone: e.target.value })}>{ZONES.map((c) => <option key={c}>{c}</option>)}</select></Field>
          </div>
          {error && <Notice tone="error">{error}</Notice>}
          <div className="flex justify-between"><button type="button" className="btn text-brand-700" onClick={finish} disabled={busy}>Skip setup</button><button className="btn-primary" disabled={busy}>Next</button></div>
        </form>
      ) : (
        <div className="space-y-4">
          <p className="text-sm text-ink-700">Tick what you sell and enter what is on the shelf. You can leave amounts empty and add more later by speaking or scanning.</p>
          <ul className="card divide-y divide-ink-100 px-4">
            {data?.items.map((i) => { const r = rows[i.key] ?? {}; return (
              <li key={i.key} className="flex flex-wrap items-center gap-3 py-2">
                <label className="flex min-h-[44px] min-w-[10rem] flex-1 items-center gap-3"><input type="checkbox" className="h-5 w-5" checked={Boolean(r.on)} onChange={(e) => set(i.key, { on: e.target.checked })} /><span data-no-translate className="font-medium">{i.displayName}{i.displayName !== i.name && <span className="text-sm text-ink-700"> · {i.name}</span>}</span></label>
                {r.on && <><label className="flex items-center gap-2 text-sm"><input type="number" min="0" step="any" aria-label="Quantity" className="field !w-24" value={r.qty ?? ''} onChange={(e) => set(i.key, { qty: e.target.value })} /><span>{i.baseUnit}</span></label>
                  <label className="flex items-center gap-2 text-sm"><span>Cost</span><input type="number" min="0" step="any" className="field !w-24" value={r.cost ?? ''} onChange={(e) => set(i.key, { cost: e.target.value })} /></label></>}
              </li>); })}
          </ul>
          {error && <Notice tone="error">{error}</Notice>}
          <div className="sticky bottom-0 flex justify-between bg-ink-50 py-3"><button className="btn text-brand-700" onClick={finish} disabled={busy}>Skip for now</button><button className="btn-primary" disabled={busy || !chosen.length} onClick={addStock}><span>Add to my shop</span>{chosen.length > 0 && <span data-no-translate>({chosen.length})</span>}</button></div>
        </div>
      )}
    </main>
  );
}
