import { Navigate, Route, Routes } from 'react-router-dom';
import Layout from './components/Layout.jsx';
import SignIn from './pages/SignIn.jsx';
import Welcome from './pages/Welcome.jsx';
import Overview from './pages/Overview.jsx';
import Inventory from './pages/Inventory.jsx';
import Ledger from './pages/Ledger.jsx';
import Customers from './pages/Customers.jsx';
import Reports from './pages/Reports.jsx';
import Insights from './pages/Insights.jsx';
import Settings from './pages/Settings.jsx';

export default function App() {
  return (
    <Routes>
      <Route path="signin" element={<SignIn />} />
      <Route path="welcome" element={<Welcome />} />
      <Route element={<Layout />}>
        <Route path="overview" element={<Overview />} />
        <Route path="inventory" element={<Inventory />} />
        <Route path="purchases" element={<Ledger key="p" group="purchases" title="Purchases" add={['purchase', 'Add purchase']} />} />
        <Route path="sales" element={<Ledger key="s" group="sales" title="Sales" add={['sale', 'Record sale']} />} />
        <Route path="expenses" element={<Ledger key="e" group="expenses" title="Expenses" add={['expense', 'Add expense']} />} />
        <Route path="transactions" element={<Ledger key="t" title="Transactions" />} />
        <Route path="customers" element={<Customers />} />
        <Route path="reports" element={<Reports />} />
        <Route path="insights" element={<Insights />} />
        <Route path="settings" element={<Settings />} />
        <Route path="*" element={<Navigate to="/overview" replace />} />
      </Route>
    </Routes>
  );
}
