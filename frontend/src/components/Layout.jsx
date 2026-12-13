import { useEffect, useState } from 'react';
import { NavLink, Navigate, Outlet, useLocation } from 'react-router-dom';
import { BarChart3, Boxes, Home, Lightbulb, ListOrdered, LogOut, Menu, Mic, Receipt, Settings, ShoppingCart, TrendingUp, Users, X } from 'lucide-react';
import { useApp } from '../context/AppContext.jsx';
import { Loading, Notice, Toast } from './ui.jsx';
import VoicePanel from './VoicePanel.jsx';

const NAV = [
  ['/overview', 'Overview', Home], ['/inventory', 'Inventory', Boxes], ['/purchases', 'Purchases', ShoppingCart], ['/sales', 'Sales', TrendingUp], ['/expenses', 'Expenses', Receipt],
  ['/transactions', 'Transactions', ListOrdered], ['/customers', 'Customers & credit', Users], ['/reports', 'Reports', BarChart3], ['/insights', 'Insights', Lightbulb], ['/settings', 'Settings', Settings],
];

export default function Layout() {
  const { business, serverDown, signOut, config } = useApp();
  const [menu, setMenu] = useState(false);
  const [voice, setVoice] = useState(false);
  const { pathname } = useLocation();
  useEffect(() => setMenu(false), [pathname]);
  if (business === undefined) return serverDown ? <div className="mx-auto max-w-md p-6"><Notice tone="error" title="Can't reach the server">Trying again every few seconds.</Notice></div> : <Loading />;
  if (!business) return <Navigate to="/signin" replace />;
  if (!business.onboarded) return <Navigate to="/welcome" replace />;

  const side = (
    <div className="flex h-full flex-col p-3">
      <div className="flex items-center gap-3 px-2 py-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-brand-600 text-white"><Mic className="h-5 w-5" /></span>
        <div className="min-w-0"><p className="font-bold leading-tight" data-no-translate>Dukaan Saathi</p><p className="truncate text-sm text-ink-700" data-no-translate>{business.name}</p></div>
      </div>
      <nav aria-label="Main" className="mt-2 flex-1 space-y-0.5 overflow-y-auto">{NAV.map(([to, label, Icon]) => <NavLink key={to} to={to} className={({ isActive }) => `nav-link ${isActive ? 'nav-link-active' : ''}`}><Icon className="h-5 w-5 shrink-0" aria-hidden /><span>{label}</span></NavLink>)}</nav>
      <button className="nav-link w-full" onClick={signOut}><LogOut className="h-5 w-5" aria-hidden /><span>Sign out</span></button>
    </div>
  );
  return (
    <div className="lg:pl-60">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:rounded focus:bg-white focus:p-3">Skip to content</a>
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-60 border-r border-ink-100 bg-white lg:block">{side}</aside>
      <header className="sticky top-0 z-20 flex items-center gap-3 border-b border-ink-100 bg-white px-3 py-2 lg:hidden">
        <button className="flex h-11 w-11 items-center justify-center rounded-lg hover:bg-ink-50" onClick={() => setMenu(true)} aria-label="Open menu"><Menu className="h-6 w-6" /></button>
        <p className="truncate font-bold" data-no-translate>{business.name}</p>
      </header>
      {menu && <div className="fixed inset-0 z-40 bg-ink-950/50 lg:hidden" onClick={() => setMenu(false)}><aside className="h-full w-64 bg-white" onClick={(e) => e.stopPropagation()}><button className="absolute left-[13.2rem] top-4 flex h-11 w-11 items-center justify-center" onClick={() => setMenu(false)} aria-label="Close menu"><X className="h-5 w-5" /></button>{side}</aside></div>}
      <main id="main" className="mx-auto max-w-6xl space-y-4 p-4 pb-28 sm:p-6 sm:pb-28">
        {serverDown && <Notice tone="error" title="Can't reach the server">Showing the last loaded figures. Trying again every few seconds.</Notice>}
        {config?.dbConnected && !config.dbTransactional && <Notice tone="error" title="Saving is switched off">The database must run as a replica set. See the setup guide.</Notice>}
        <Outlet />
      </main>
      <button className="fixed bottom-5 right-5 z-30 flex h-16 items-center gap-2 rounded-full bg-brand-600 px-6 font-semibold text-white shadow-lg hover:bg-brand-700 focus-visible:outline focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-brand-500" onClick={() => setVoice(true)}><Mic className="h-6 w-6" aria-hidden /><span>Speak</span></button>
      <VoicePanel open={voice} onClose={() => setVoice(false)} />
      <Toast />
    </div>
  );
}
