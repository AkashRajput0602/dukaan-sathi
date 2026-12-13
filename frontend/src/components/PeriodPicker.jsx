import { dayOf } from '../services/format.js';

const RANGES = [['today', 'Today'], ['yesterday', 'Yesterday'], ['week', 'This week'], ['month', 'This month'], ['last30', 'Last 30 days'], ['custom', 'Choose dates']];
export default function PeriodPicker({ value, onChange }) {
  const today = dayOf();
  return (
    <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Period">
      {RANGES.map(([k, label]) => <button key={k} aria-pressed={value.range === k} className={`chip ${value.range === k ? 'chip-on' : ''}`} onClick={() => onChange(k === 'custom' ? { range: k, from: today, to: today } : { range: k })}>{label}</button>)}
      {value.range === 'custom' && <span className="flex items-center gap-2">{['from', 'to'].map((k) => <input key={k} type="date" aria-label={k === 'from' ? 'From' : 'To'} className="field !w-auto" max={k === 'from' ? value.to : today} min={k === 'to' ? value.from : undefined} value={value[k]} onChange={(e) => e.target.value && onChange({ ...value, [k]: e.target.value })} />)}</span>}
    </div>
  );
}
