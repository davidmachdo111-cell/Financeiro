import { useFinance } from '../context/FinanceContext';
import { PersonFilter } from '../types/finance';

export function PersonFilterBar() {
  const { state, personFilter, setPersonFilter } = useFinance();

  const davidName = state.profiles.find((p) => p.id === 'david')?.name || 'David';
  const anaName = state.profiles.find((p) => p.id === 'ana')?.name || 'Ana';

  const options: Array<{ id: PersonFilter; label: string }> = [
    { id: 'all', label: 'Casal (Todos)' },
    { id: 'david', label: davidName },
    { id: 'ana', label: anaName },
  ];

  return (
    <div
      className="inline-flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800/80 border border-slate-200/70 dark:border-slate-800"
      role="group"
      aria-label="Filtrar por pessoa"
    >
      {options.map((opt) => {
        const active = personFilter === opt.id;
        return (
          <button
            key={opt.id}
            type="button"
            onClick={() => setPersonFilter(opt.id)}
            className={`px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
              active
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}
