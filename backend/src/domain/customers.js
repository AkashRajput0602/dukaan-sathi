import { round2 } from './money.js';

/** balance = credit given − payments received (per customer). Positive means the customer owes money. */
export function buildCustomerBalances(customers, creditTxns) {
  const map = new Map(customers.map((c) => [String(c._id), { credit: 0, paid: 0, lastActivity: null, lastPayment: null }]));
  for (const tx of creditTxns) {
    const e = map.get(String(tx.customerId));
    if (!e) continue;
    if (tx.type === 'credit') e.credit += tx.amount;
    if (tx.type === 'payment_received') {
      e.paid += tx.amount;
      if (!e.lastPayment || new Date(tx.date) > new Date(e.lastPayment)) e.lastPayment = tx.date;
    }
    if (!e.lastActivity || new Date(tx.date) > new Date(e.lastActivity)) e.lastActivity = tx.date;
  }
  return customers.map((c) => {
    const e = map.get(String(c._id));
    return { _id: c._id, name: c.name, phone: c.phone || '', totalCredit: round2(e.credit), totalPaid: round2(e.paid), balance: round2(e.credit - e.paid), lastActivity: e.lastActivity, lastPayment: e.lastPayment };
  });
}

/** Adds `balanceAfter` to credit/payment entries (what the customer owed after that entry). Output is newest first. */
export function withRunningBalance(history) {
  const asc = [...history].sort((a, b) => new Date(a.date) - new Date(b.date) || new Date(a.createdAt || 0) - new Date(b.createdAt || 0));
  let bal = 0;
  return asc.map((t) => {
    if (t.type === 'credit') bal += t.amount; else if (t.type === 'payment_received') bal -= t.amount; else return { ...t };
    return { ...t, balanceAfter: round2(bal) };
  }).reverse();
}
