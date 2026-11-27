import { FinanceProvider, useFinance } from './context/FinanceContext';
import { AppShell } from './components/AppShell';
import { TransactionModal } from './components/TransactionModal';
import { ToastContainer } from './components/ToastContainer';
import { MonthlyView } from './views/MonthlyView';
import { BillsView } from './views/BillsView';
import { AnnualView } from './views/AnnualView';
import { InvestmentsView } from './views/InvestmentsView';
import { GoalsView } from './views/GoalsView';
import { SettingsView } from './views/SettingsView';

function ActiveSectionRouter() {
  const { activeSection } = useFinance();

  switch (activeSection) {
    case 'monthly':
      return <MonthlyView />;
    case 'bills':
      return <BillsView />;
    case 'annual':
      return <AnnualView />;
    case 'investments':
      return <InvestmentsView />;
    case 'goals':
      return <GoalsView />;
    case 'settings':
      return <SettingsView />;
    default:
      return <MonthlyView />;
  }
}

export default function App() {
  return (
    <FinanceProvider>
      <AppShell>
        <ActiveSectionRouter />
      </AppShell>
      <TransactionModal />
      <ToastContainer />
    </FinanceProvider>
  );
}
