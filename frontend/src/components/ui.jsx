import { useEffect, useRef } from 'react';
import { AlertTriangle, CheckCircle2, X } from 'lucide-react';
import { TYPE_META } from '../services/catalog.js';
import { useApp } from '../context/AppContext.jsx';

const TONES = { gain: 'bg-gain-100 text-gain-600', loss: 'bg-loss-100 text-loss-600', due: 'bg-due-100 text-due-600', brand: 'bg-brand-100 text-brand-700', neutral: 'bg-ink-100 text-ink-800' };

export const TypeBadge = ({ type }) => {
  const m = TYPE_META[type] || { label: type, tone: 'neutral' };
  return <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${TONES[m.tone]}`}>{m.label}</span>;
};

export const Pill = ({ tone = 'neutral', children }) => (
  <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ${TONES[tone]}`}>{children}</span>
);

export function Notice({ tone = 'info', title, children, action }) {
  const styles = { info: 'bg-brand-50 text-ink-950', warn: 'bg-due-100 text-ink-950', error: 'bg-loss-100 text-loss-600', ok: 'bg-gain-100 text-gain-600' };
  const Icon = tone === 'ok' ? CheckCircle2 : AlertTriangle;
  return (
    <div role={tone === 'error' ? 'alert' : 'status'} className={`flex items-start gap-3 rounded-xl p-3 text-sm ${styles[tone]}`}>
      <Icon className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
      <div className="min-w-0 flex-1">
        {title && <p className="font-semibold">{title}</p>}
        <div>{children}</div>
      </div>
      {action}
    </div>
  );
}

export function Modal({ title, onClose, children, wide = false }) {
  const box = useRef(null), close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    const before = document.activeElement;
    (box.current.querySelector('[autofocus],input,select') ?? box.current).focus?.();
    return () => before?.focus?.();
  }, []);
  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') close.current();
      if (e.key !== 'Tab') return;
      const all = [...box.current.querySelectorAll('button,a[href],input,select,textarea')].filter((x) => !x.disabled);
      const edge = e.shiftKey ? all[0] : all.at(-1);
      if (document.activeElement === edge) { e.preventDefault(); (e.shiftKey ? all.at(-1) : all[0]).focus(); }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);
  return (
    <div className="fixed inset-0 z-50 !m-0 flex items-end justify-center bg-ink-950/50 p-0 sm:items-center sm:p-4" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div ref={box} tabIndex={-1} role="dialog" aria-modal="true" aria-label={title} className={`max-h-[92vh] w-full overflow-y-auto rounded-t-xl bg-white p-5 shadow-xl focus:outline-none sm:rounded-xl ${wide ? 'sm:max-w-3xl' : 'sm:max-w-md'}`}>
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-bold">{title}</h2>
          <button onClick={onClose} className="flex h-11 w-11 items-center justify-center rounded-lg hover:bg-ink-50" aria-label="Close"><X className="h-5 w-5" /></button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function Toast() {
  const { toast } = useApp();
  if (!toast) return null;
  return (
    <div role="status" aria-live="polite" className={`fixed bottom-24 left-1/2 w-max max-w-[92vw] z-[60] -translate-x-1/2 rounded-xl px-4 py-3 text-sm font-semibold text-white shadow-lg md:bottom-6 ${toast.tone === 'error' ? 'bg-loss-600' : 'bg-ink-900'}`}>
      {toast.message}
    </div>
  );
}

export const Empty = ({ title, children }) => (
  <div className="py-10 text-center">
    <p className="font-semibold">{title}</p>
    <div className="mt-1 text-sm text-ink-700">{children}</div>
  </div>
);

export const Spinner = () => <div className="h-5 w-5 animate-spin rounded-full border-2 border-ink-100 border-t-brand-600" role="progressbar" aria-label="Loading" />;

export const Loading = () => <div className="flex justify-center py-12"><Spinner /></div>;
export const PageHead = ({ title, note, children }) => (
  <div className="flex flex-wrap items-center justify-between gap-3">
    <div><h1 className="text-2xl font-bold tracking-tight">{title}</h1>{note && <p className="text-sm text-ink-700">{note}</p>}</div>
    {children && <div className="flex flex-wrap gap-2">{children}</div>}
  </div>
);
export const Field = ({ label, id, children, hint }) => <div><label className="label" htmlFor={id}>{label}</label>{children}{hint && <p className="mt-1 text-xs text-ink-700">{hint}</p>}</div>;
/** Product name in the shop's language, with the saved name beside it when they differ. */
export const ProductName = ({ p }) => <span data-no-translate><span className="font-semibold">{p.displayName || p.name}</span>{p.displayName && p.displayName !== p.name && <span className="text-ink-700"> · {p.name}</span>}</span>;
