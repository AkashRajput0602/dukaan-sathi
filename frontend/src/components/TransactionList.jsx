import { fmtDate, fmtTime, money, qty } from '../services/format.js';
import { Pill, TypeBadge } from './ui.jsx';
import { useApp } from '../context/AppContext.jsx';

const SIGN = { sale: '+', payment_received: '+', expense: '−', purchase: '−' };
/** What the entry is about: its products, its customer, or its note. */
export const entrySummary = (t) => (t.items?.length ? t.items.slice(0, 2).map((i) => `${i.displayName ?? i.productName}, ${qty(i.quantity, i.unit)}`).join(' + ') + (t.items.length > 2 ? ` +${t.items.length - 2}` : '') : t.description || t.customerName || t.expenseCategory || '');

export default function TransactionList({ items, onOpen }) {
  const { language } = useApp();
  return (
    <ul className="divide-y divide-ink-100">
      {items.map((t) => {
        const body = (
          <>
            <span className="min-w-0 flex-1">
              <span className="flex flex-wrap items-center gap-1.5"><TypeBadge type={t.type} />{t.status === 'corrected' && <Pill tone="due">Replaced</Pill>}{t.status === 'reversed' && <Pill tone="loss">Cancelled</Pill>}{t.correctsId && <Pill>Corrected</Pill>}{t.isDemo && <Pill>Sample</Pill>}</span>
              <span data-no-translate className={`mt-1 block truncate text-sm font-semibold ${t.status !== 'confirmed' ? 'text-ink-700 line-through' : ''}`}>{entrySummary(t)}</span>
              <span className="block text-xs text-ink-700" data-no-translate>{fmtDate(t.date, language)}, {fmtTime(t.date, language)}{t.balanceAfter != null && ` · ${money(t.balanceAfter)}`}</span>
            </span>
            <span data-no-translate className="shrink-0 text-base font-bold">{t.amount != null ? `${SIGN[t.type] ?? ''}${money(t.amount)}` : ''}</span>
          </>
        );
        return <li key={t._id}>{onOpen ? <button className="flex w-full items-center gap-3 py-3 text-left hover:bg-ink-50" onClick={() => onOpen(t._id)}>{body}</button> : <div className="flex items-center gap-3 py-3">{body}</div>}</li>;
      })}
    </ul>
  );
}
