import { AlertTriangle, Info, Lightbulb, TrendingUp } from 'lucide-react';
import { api } from '../services/api.js';
import { money, qty } from '../services/format.js';
import { useLoad } from '../context/AppContext.jsx';
import { t } from '../i18n/translate.js';
import { Empty, Loading, Notice, PageHead, Pill } from '../components/ui.jsx';

const TEXT = {
  OUT_OF_STOCK: (d) => t('{name} is out of stock.', d),
  LOW_STOCK: (d) => t('{name} is low: {left} left, your level is {level}.', { ...d, name: d.displayName ?? d.name, left: qty(d.qty, d.unit), level: qty(d.threshold, d.unit) }),
  RESTOCK: (d) => t('Order about {amount} of {name}. You sell about {rate} a day, so this covers two weeks.', { ...d, name: d.displayName ?? d.name, amount: qty(d.quantity, d.unit), rate: qty(d.perDay, d.unit) }),
  TOP_PRODUCT: (d) => t('{name} sold the most this week: {amount}, {revenue}.', { ...d, name: d.displayName ?? d.name, amount: qty(d.quantity, d.unit), revenue: money(d.revenue) }),
  SALES_UP: (d) => t('Sales this week are {pct}% higher than the week before: {now}, was {before}.', { pct: d.pct, now: money(d.revenue), before: money(d.previous) }),
  SALES_DOWN: (d) => t('Sales this week are {pct}% lower than the week before: {now}, was {before}.', { pct: d.pct, now: money(d.revenue), before: money(d.previous) }),
  EXPENSE_UP: (d) => t('{category} expenses this month are {pct}% higher than last month: {amount}.', { category: t(d.category), pct: d.pct, amount: money(d.amount) }),
  PROFIT_INCOMPLETE: (d) => t('Sales worth {amount} this month have no known cost, so real profit may differ.', { amount: money(d.amount) }),
};
const KIND = { fact: ['Fact from your records', 'neutral'], estimate: ['Estimate', 'due'], recommendation: ['Suggestion', 'brand'] };
const ICON = { good: [TrendingUp, 'text-gain-600'], warn: [AlertTriangle, 'text-due-600'], bad: [AlertTriangle, 'text-loss-600'], info: [Lightbulb, 'text-brand-600'] };

export default function Insights() {
  const { data, error } = useLoad(() => api.insights());
  return (
    <>
      <PageHead title="Insights" note="Worked out from your own entries with fixed rules. No AI model writes these numbers." />
      {error && <Notice tone="error">{error}</Notice>}
      {!data ? !error && <Loading /> : data.items.length === 0 ? <section className="card"><Empty title="Nothing to point out yet">Insights appear after a few days of entries.</Empty></section> : (
        <ul className="card divide-y divide-ink-100 px-4">{data.items.map((i, n) => {
          const [Icon, color] = ICON[i.tone] ?? [Info, 'text-ink-700'];
          return <li key={n} className="flex items-start gap-3 py-4"><Icon className={`mt-0.5 h-5 w-5 shrink-0 ${color}`} aria-hidden /><div><p className="mb-1.5 font-medium" data-no-translate>{TEXT[i.code]?.(i.data)}</p><Pill tone={KIND[i.kind][1]}><span>{KIND[i.kind][0]}</span></Pill></div></li>;
        })}</ul>)}
    </>
  );
}
