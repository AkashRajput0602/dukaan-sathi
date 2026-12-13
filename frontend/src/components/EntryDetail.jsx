import { t as tr } from '../i18n/translate.js';
import { useState } from 'react';
import { api } from '../services/api.js';
import { PAYMENTS } from '../services/catalog.js';
import { fmtDate, fmtTime, money, qty } from '../services/format.js';
import { useApp, useLoad } from '../context/AppContext.jsx';
import { Loading, Modal, Notice, TypeBadge } from './ui.jsx';
import { entrySummary } from './TransactionList.jsx';
import EntryForm from './EntryForm.jsx';

const SOURCES = { voice: 'By voice', typed: 'Typed to the assistant', scan: 'Scanned', manual: 'Entered by hand', demo: 'Sample data' };
const Row = ({ label, children, own }) => (children ? <div className="flex justify-between gap-4 py-2 text-sm"><dt className="text-ink-700">{label}</dt><dd className="text-right font-semibold" {...(own ? { 'data-no-translate': true } : {})}>{children}</dd></div> : null);

export default function EntryDetail({ id, onClose }) {
  const { language, refresh, showToast } = useApp();
  const { data, error } = useLoad(() => api.transaction(id), [id]);
  const [editing, setEditing] = useState(false), [asking, setAsking] = useState(false), [problem, setProblem] = useState(''), [busy, setBusy] = useState(false);
  const t = data?.transaction;
  if (editing) return <EntryForm type={t.type} entry={t} onClose={(saved) => (saved ? onClose() : setEditing(false))} />;
  const reverse = async () => { setBusy(true); setProblem(''); try { await api.reverse(id); refresh(); showToast('Entry cancelled'); onClose(); } catch (e) { setProblem(e.message); setAsking(false); setBusy(false); } };
  return (
    <Modal title="Entry" onClose={onClose}>
      {error && <Notice tone="error">{error}</Notice>}
      {!t ? !error && <Loading /> : (
        <div className="space-y-4">
          <div className="flex items-center justify-between"><TypeBadge type={t.type} /><p className="text-2xl font-bold" data-no-translate>{t.amount != null && money(t.amount)}</p></div>
          {t.status !== 'confirmed' && <Notice tone="warn">{t.status === 'corrected' ? 'This entry was replaced by a correction and is no longer counted.' : 'This entry was cancelled and is no longer counted.'}</Notice>}
          <dl className="divide-y divide-ink-100">
            {t.items.map((i, n) => (
              <div key={n} className="py-2 text-sm"><p className="flex justify-between gap-3 font-semibold" data-no-translate><span>{i.displayName ?? i.productName}</span><span>{qty(i.quantity, i.unit)}</span></p>
                {i.totalAmount != null && <p className="flex justify-between gap-3 text-ink-700" data-no-translate><span>{money(i.unitPrice)} / {tr(i.unit)}</span><span>{money(i.totalAmount)}</span></p>}
                {['sale', 'credit'].includes(t.type) && (i.cogs == null ? <p className="text-due-600">Cost unknown, so profit is not counted</p> : <>
                  <p className="flex justify-between gap-3 text-ink-700"><span>{i.costStatus === 'estimated' ? 'Estimated cost' : 'Cost of goods'}</span><span data-no-translate>{money(i.cogs)}</span></p>
                  <p className="flex justify-between gap-3 text-ink-700"><span>Gross profit</span><span data-no-translate>{money(i.totalAmount - i.cogs)}</span></p></>)}
              </div>
            ))}
            <Row label="Category">{t.expenseCategory}</Row>
            <Row label="Customer" own>{t.customerName}</Row>
            <Row label="Supplier" own>{t.supplier}</Row>
            <Row label="Payment">{PAYMENTS[t.paymentMethod]}</Row>
            <Row label="Note" own>{t.description}</Row>
            <Row label="Date" own>{`${fmtDate(t.date, language)}, ${fmtTime(t.date, language)}`}</Row>
            <Row label="Entered">{SOURCES[t.source]}</Row>
          </dl>
          {data.previousVersions.length > 0 && <section><h3 className="mb-1 text-sm font-semibold">Earlier versions</h3><ul className="space-y-1 text-sm">{data.previousVersions.map((p) => <li key={p._id} className="flex justify-between gap-3 rounded-lg bg-ink-50 px-3 py-2" data-no-translate><span className="line-through">{entrySummary(p)}</span><span>{p.amount != null && money(p.amount)}</span></li>)}</ul></section>}
          {problem && <Notice tone="error">{problem}</Notice>}
          {t.status === 'confirmed' && (asking ? <Notice tone="warn" title="Cancel this entry?"><p>Stock and reports go back as if it never happened. It stays visible in the history.</p><div className="mt-3 flex gap-2"><button className="btn-ghost" onClick={() => setAsking(false)}>Keep it</button><button className="btn-danger" disabled={busy} onClick={reverse}>Cancel entry</button></div></Notice>
            : <div className="flex justify-end gap-2"><button className="btn-ghost text-loss-600" onClick={() => setAsking(true)}>Cancel entry</button><button className="btn-primary" onClick={() => setEditing(true)}>Correct</button></div>)}
        </div>
      )}
    </Modal>
  );
}
