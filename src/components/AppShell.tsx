import React from 'react';
import {
  BarChart3,
  CalendarRange,
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  Cloud,
  CloudOff,
  HardDrive,
  Moon,
  PiggyBank,
  Plus,
  RefreshCw,
  Settings,
  Sun,
  Target,
  Wallet,
} from 'lucide-react';
import { useFinance } from '../context/FinanceContext';
import { ActiveSection, SyncStatus } from '../types/finance';
import { MONTHS_FULL, MONTHS_SHORT } from '../utils/formatters';

function getSyncMeta(status: SyncStatus): {
  label: string;
  shortLabel: string;
  title: string;
  colorClass: string;
  icon: React.ReactNode;
} {
  switch (status) {
    case 'synced':
      return {
        label: 'Sincronizado',
        shortLabel: 'Sincronizado',
        title: 'Sincronização em tempo real ativa com Supabase',
        colorClass: 'text-emerald-700 dark:text-emerald-400',
        icon: <Cloud className="w-3.5 h-3.5 shrink-0" />,
      };
    case 'syncing':
      return {
        label: 'Sincronizando...',
        shortLabel: 'Sincronizando',
        title: 'Enviando ou recebendo alterações do Supabase',
        colorClass: 'text-teal-700 dark:text-teal-400',
        icon: <RefreshCw className="w-3.5 h-3.5 shrink-0 animate-spin" />,
      };
    case 'error':
      return {
        label: 'Erro de sincronização',
        shortLabel: 'Offline',
        title: 'Falha ao conectar com Supabase. Os dados continuam salvos localmente.',
        colorClass: 'text-amber-700 dark:text-amber-400',
        icon: <CloudOff className="w-3.5 h-3.5 shrink-0" />,
      };
    default:
      return {
        label: 'Modo Local',
        shortLabel: 'Local',
        title: 'Dados salvos apenas neste navegador (Supabase não configurado)',
        colorClass: 'text-slate-500 dark:text-slate-400',
        icon: <HardDrive className="w-3.5 h-3.5 shrink-0" />,
      };
  }
}

interface NavItem {
  id: ActiveSection;
  label: string;
  shortLabel: string;
  icon: React.ReactNode;
}

const NAV_ITEMS: NavItem[] = [
  {
    id: 'monthly',
    label: 'Visão Mensal',
    shortLabel: 'Mensal',
    icon: <CalendarRange className="w-4 h-4" />,
  },
  {
    id: 'bills',
    label: 'Contas a Pagar',
    shortLabel: 'Contas',
    icon: <CheckSquare className="w-4 h-4" />,
  },
  {
    id: 'annual',
    label: 'Panorama Anual',
    shortLabel: 'Anual',
    icon: <BarChart3 className="w-4 h-4" />,
  },
  {
    id: 'investments',
    label: 'Investimentos',
    shortLabel: 'Investir',
    icon: <PiggyBank className="w-4 h-4" />,
  },
  {
    id: 'goals',
    label: 'Metas Financeiras',
    shortLabel: 'Metas',
    icon: <Target className="w-4 h-4" />,
  },
  {
    id: 'settings',
    label: 'Configurações',
    shortLabel: 'Ajustes',
    icon: <Settings className="w-4 h-4" />,
  },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const {
    state,
    activeSection,
    setActiveSection,
    selectedYear,
    setSelectedYear,
    selectedMonth,
    setSelectedMonth,
    syncStatus,
    toggleTheme,
    openNewTransactionModal,
  } = useFinance();

  const davidName = state.profiles.find((p) => p.id === 'david')?.name || 'David';
  const anaName = state.profiles.find((p) => p.id === 'ana')?.name || 'Ana';
  const currentNav = NAV_ITEMS.find((n) => n.id === activeSection) || NAV_ITEMS[0];
  const syncMeta = getSyncMeta(syncStatus);

  const handleMonthClick = (monthIdx: number) => {
    setSelectedMonth(monthIdx);
    if (activeSection === 'annual' || activeSection === 'settings') {
      setActiveSection('monthly');
    }
  };

  return (
    <div className="min-h-screen flex bg-slate-50 dark:bg-[#090D16] text-slate-900 dark:text-slate-100">
      {/* Desktop Sidebar (> 1024px) */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:fixed lg:inset-y-0 bg-white dark:bg-[#0F1523] border-r border-slate-200 dark:border-slate-800/90 z-30">
        {/* Brand */}
        <div className="h-16 px-6 flex items-center gap-3 border-b border-slate-200 dark:border-slate-800/90 shrink-0">
          <div className="w-8 h-8 rounded-lg bg-teal-700 dark:bg-teal-600 text-white flex items-center justify-center shrink-0">
            <Wallet className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="text-sm font-bold tracking-tight text-slate-900 dark:text-slate-100 truncate">
              {davidName} & {anaName}
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
              Controle Financeiro
            </div>
          </div>
        </div>

        {/* Navigation Links */}
        <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto" aria-label="Menu principal">
          {NAV_ITEMS.map((item) => {
            const active = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveSection(item.id)}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-sm font-medium transition-colors cursor-pointer ${
                  active
                    ? 'bg-teal-50 dark:bg-teal-950/50 text-teal-800 dark:text-teal-300'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/60 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                <span className={active ? 'text-teal-700 dark:text-teal-400' : 'text-slate-400'}>
                  {item.icon}
                </span>
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Sidebar Footer: Sync Status + CTA */}
        <div className="p-4 border-t border-slate-200 dark:border-slate-800/90 space-y-3">
          <div
            title={syncMeta.title}
            className={`flex items-center gap-2 px-1 text-xs font-medium ${syncMeta.colorClass}`}
          >
            {syncMeta.icon}
            <span className="truncate">{syncMeta.label}</span>
          </div>
          <button
            type="button"
            onClick={() => openNewTransactionModal('debit')}
            className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg text-sm font-medium text-white bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 transition-colors cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Novo Lançamento</span>
          </button>
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex-1 flex flex-col min-w-0 lg:pl-64">
        {/* Sticky Top Header + Tablet Nav + 12-Month Strip */}
        <header className="sticky top-0 z-20 bg-white/95 dark:bg-[#0F1523]/95 backdrop-blur-sm border-b border-slate-200 dark:border-slate-800/90">
          {/* Top Row */}
          <div className="h-13 sm:h-15 px-3.5 sm:px-6 lg:px-8 flex items-center justify-between gap-2 sm:gap-3">
            {/* Left: Brand (Mobile/Tablet) or Section Title */}
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="lg:hidden w-7 h-7 rounded-lg bg-teal-700 dark:bg-teal-600 text-white flex items-center justify-center shrink-0">
                <Wallet className="w-3.5 h-3.5" />
              </div>
              <div className="min-w-0 flex items-center gap-2">
                <h1 className="text-sm sm:text-base font-semibold text-slate-900 dark:text-slate-100 truncate">
                  {currentNav.label}
                </h1>
                <span
                  aria-hidden="true"
                  className="lg:hidden text-slate-300 dark:text-slate-700"
                >
                  ·
                </span>
                <span
                  title={syncMeta.title}
                  className={`lg:hidden inline-flex items-center gap-1 text-[11px] font-medium whitespace-nowrap shrink-0 ${syncMeta.colorClass}`}
                >
                  {syncMeta.icon}
                  <span className="hidden sm:inline">{syncMeta.shortLabel}</span>
                </span>
              </div>
            </div>

            {/* Right: Year Selector + Theme Toggle + Primary CTA (Tablet & Desktop) */}
            <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
              {/* Year Selector */}
              <div className="inline-flex items-center rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900">
                <button
                  type="button"
                  onClick={() => setSelectedYear(selectedYear - 1)}
                  aria-label="Ano anterior"
                  className="p-2 text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 transition-colors cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <span className="px-1.5 sm:px-2.5 text-xs sm:text-sm font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100 select-none">
                  {selectedYear}
                </span>
                <button
                  type="button"
                  onClick={() => setSelectedYear(selectedYear + 1)}
                  aria-label="Próximo ano"
                  className="p-2 text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 transition-colors cursor-pointer"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>

              {/* Theme Toggle */}
              <button
                type="button"
                onClick={toggleTheme}
                aria-label={
                  state.theme === 'dark' ? 'Alternar para modo claro' : 'Alternar para modo escuro'
                }
                title={state.theme === 'dark' ? 'Modo Claro' : 'Modo Escuro'}
                className="p-2.5 sm:p-2 rounded-lg border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              >
                {state.theme === 'dark' ? (
                  <Sun className="w-4 h-4" />
                ) : (
                  <Moon className="w-4 h-4" />
                )}
              </button>

              {/* Primary CTA (Tablet & Desktop; Mobile uses dedicated Floating Action Button) */}
              <button
                type="button"
                onClick={() => openNewTransactionModal('debit')}
                className="hidden md:inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-medium text-white bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Novo Lançamento</span>
              </button>
            </div>
          </div>

          {/* Tablet Horizontal Navigation (768px to 1024px) */}
          <nav
            aria-label="Navegação tablet"
            className="hidden md:flex lg:hidden items-center gap-1 px-6 py-1.5 border-t border-slate-100 dark:border-slate-800/80 overflow-x-auto no-scrollbar"
          >
            {NAV_ITEMS.map((item) => {
              const active = activeSection === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveSection(item.id)}
                  className={`inline-flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    active
                      ? 'bg-teal-50 dark:bg-teal-950/50 text-teal-800 dark:text-teal-300'
                      : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/60 hover:text-slate-900 dark:hover:text-slate-100'
                  }`}
                >
                  {item.icon}
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>

          {/* 12-Month Selector Strip */}
          <div className="px-3 sm:px-6 lg:px-8 border-t border-slate-100 dark:border-slate-800/80">
            <div
              className="flex items-center lg:grid lg:grid-cols-12 gap-1 overflow-x-auto no-scrollbar py-1.5"
              role="tablist"
              aria-label="Meses do ano"
            >
              {MONTHS_SHORT.map((label, idx) => {
                const isSelected = selectedMonth === idx;
                return (
                  <button
                    key={label}
                    type="button"
                    role="tab"
                    aria-selected={isSelected}
                    aria-label={`${MONTHS_FULL[idx]} de ${selectedYear}`}
                    onClick={() => handleMonthClick(idx)}
                    className={`px-3 lg:px-1 py-1.5 rounded-md text-xs font-medium whitespace-nowrap shrink-0 text-center transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-teal-700 dark:bg-teal-600 text-white font-semibold'
                        : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-slate-100'
                    }`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          </div>
        </header>

        {/* Main Content Viewport */}
        <main className="flex-1 w-full max-w-[1320px] mx-auto px-3.5 sm:px-6 lg:px-8 py-4 sm:py-6 pb-28 md:pb-10">
          {children}
        </main>
      </div>

      {/* Mobile Floating Action Button (< 768px) */}
      <button
        type="button"
        onClick={() => openNewTransactionModal('debit')}
        aria-label="Novo lançamento"
        className="md:hidden fixed right-4 bottom-18 z-30 w-13 h-13 rounded-full bg-teal-700 hover:bg-teal-800 active:scale-95 dark:bg-teal-600 dark:hover:bg-teal-500 text-white shadow-lg shadow-teal-950/25 flex items-center justify-center transition-transform cursor-pointer"
      >
        <Plus className="w-6 h-6 stroke-[2.25]" />
      </button>

      {/* Mobile Bottom Navigation Bar (< 768px) */}
      <nav
        aria-label="Navegação móvel"
        className="md:hidden fixed bottom-0 inset-x-0 z-30 bg-white/95 dark:bg-[#0F1523]/95 backdrop-blur-sm border-t border-slate-200 dark:border-slate-800 pb-[env(safe-area-inset-bottom)]"
      >
        <div className="grid grid-cols-6 h-14">
          {NAV_ITEMS.map((item) => {
            const active = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveSection(item.id)}
                className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium transition-colors cursor-pointer ${
                  active
                    ? 'text-teal-700 dark:text-teal-400'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                {item.icon}
                <span className="truncate max-w-full px-0.5">{item.shortLabel}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
