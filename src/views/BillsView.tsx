import { useFinance } from '../context/FinanceContext';
import { MONTHS_FULL } from '../utils/formatters';
import { BillsChecklistPanel } from '../components/BillsChecklistPanel';
import { PersonFilterBar } from '../components/PersonFilterBar';

export function BillsView() {
  const { selectedMonth, selectedYear } = useFinance();

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            Contas a Pagar · {MONTHS_FULL[selectedMonth]} {selectedYear}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Dê baixa nas contas fixas e faturas fechadas dos cartões do mês
          </p>
        </div>
        <PersonFilterBar />
      </div>

      <BillsChecklistPanel />
    </div>
  );
}
