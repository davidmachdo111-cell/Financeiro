import React, { useEffect, useRef, useState } from 'react';
import {
  CreditCard as CreditCardIcon,
  Download,
  FileSpreadsheet,
  Pencil,
  Plus,
  Trash2,
  Upload,
  Check,
  X,
} from 'lucide-react';
import { useFinance } from '../context/FinanceContext';
import {
  Category,
  CreditCard,
  DefaultMonthMode,
  IndividualPersonId,
} from '../types/finance';
import {
  formatBRL,
  formatNumberToInput,
  getInitialReferenceMonthYear,
  MONTHS_FULL,
  parseMoneyInput,
} from '../utils/formatters';
import { HOUSEHOLD_ID } from '../services/supabaseClient';
import { ConfirmModal } from '../components/ScopeConfirmModal';

const COLOR_SWATCHES = [
  '#0D9488',
  '#2563EB',
  '#4F46E5',
  '#7C3AED',
  '#DB2777',
  '#DC2626',
  '#EA580C',
  '#CA8A04',
  '#16A34A',
  '#334155',
];

export function SettingsView() {
  const {
    state,
    syncStatus,
    isSupabaseEnabled,
    updateDefaultMonthMode,
    deviceOwner,
    setDeviceOwner,
    addCategory,
    updateCategory,
    deleteCategory,
    addCard,
    updateCard,
    deleteCard,
    updateProfileName,
    exportJson,
    exportCsv,
    importJson,
    clearAllData,
  } = useFinance();

  // Profiles state
  const davidProfile = state.profiles.find((p) => p.id === 'david');
  const anaProfile = state.profiles.find((p) => p.id === 'ana');
  const [davidInput, setDavidInput] = useState(davidProfile?.name || 'David');
  const [anaInput, setAnaInput] = useState(anaProfile?.name || 'Ana');

  useEffect(() => {
    setDavidInput(davidProfile?.name || 'David');
  }, [davidProfile?.name]);

  useEffect(() => {
    setAnaInput(anaProfile?.name || 'Ana');
  }, [anaProfile?.name]);

  // New Category form
  const [newCatName, setNewCatName] = useState('');
  const [newCatBudget, setNewCatBudget] = useState('');
  const [newCatColor, setNewCatColor] = useState(COLOR_SWATCHES[0]);

  // Inline Edit Category
  const [editingCatId, setEditingCatId] = useState<string | null>(null);
  const [editCatName, setEditCatName] = useState('');
  const [editCatBudget, setEditCatBudget] = useState('');

  // New / Edit Card
  const [cardName, setCardName] = useState('');
  const [cardHolder, setCardHolder] = useState<IndividualPersonId>('david');
  const [cardClosingDay, setCardClosingDay] = useState(3);
  const [cardDueDay, setCardDueDay] = useState(10);
  const [editingCardId, setEditingCardId] = useState<string | null>(null);

  // Confirm modals
  const [deleteCatTarget, setDeleteCatTarget] = useState<Category | null>(null);
  const [deleteCardTarget, setDeleteCardTarget] = useState<CreditCard | null>(null);
  const [clearModalOpen, setClearModalOpen] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleSaveProfile = (id: IndividualPersonId, name: string) => {
    if (!name.trim()) return;
    updateProfileName(id, name.trim());
  };

  const handleCreateCategory = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCatName.trim()) return;
    addCategory(newCatName.trim(), parseMoneyInput(newCatBudget), newCatColor);
    setNewCatName('');
    setNewCatBudget('');
  };

  const startEditCategory = (cat: Category) => {
    setEditingCatId(cat.id);
    setEditCatName(cat.name);
    setEditCatBudget(formatNumberToInput(cat.monthlyBudget));
  };

  const saveEditCategory = (id: string) => {
    if (!editCatName.trim()) return;
    updateCategory(id, {
      name: editCatName.trim(),
      monthlyBudget: parseMoneyInput(editCatBudget),
    });
    setEditingCatId(null);
  };

  const handleSaveCard = (e: React.FormEvent) => {
    e.preventDefault();
    if (!cardName.trim()) return;

    const payload = {
      name: cardName.trim(),
      holderId: cardHolder,
      closingDay: Math.max(1, Math.min(31, cardClosingDay)),
      dueDay: Math.max(1, Math.min(31, cardDueDay)),
      color: cardHolder === 'david' ? '#1E293B' : '#0F766E',
    };

    if (editingCardId) {
      updateCard(editingCardId, payload);
      setEditingCardId(null);
    } else {
      addCard(payload);
    }

    setCardName('');
    setCardClosingDay(3);
    setCardDueDay(10);
  };

  const startEditCard = (card: CreditCard) => {
    setEditingCardId(card.id);
    setCardName(card.name);
    setCardHolder(card.holderId);
    setCardClosingDay(card.closingDay);
    setCardDueDay(card.dueDay);
  };

  const handleImportFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        importJson(reader.result);
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const totalMonthlyBudget = state.categories.reduce(
    (acc, c) => acc + (c.monthlyBudget || 0),
    0
  );

  const nextMonthPreview = getInitialReferenceMonthYear('next_month');
  const currentMonthPreview = getInitialReferenceMonthYear('current_month');

  return (
    <div className="space-y-8 max-w-5xl">
      <div>
        <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
          Configurações
        </h2>
        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
          Personalize perfis, abertura do mês, tetos mensais por categoria, cartões e backups
        </p>
      </div>

      {/* Section 0A: Quem está usando este aparelho (salvo localmente) */}
      <section className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6 space-y-4">
        <div>
          <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Quem está usando este aparelho
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Salvo apenas neste dispositivo — pré-seleciona automaticamente o responsável ao abrir um novo lançamento
          </p>
        </div>

        <div
          className="grid grid-cols-1 sm:grid-cols-3 gap-3"
          role="radiogroup"
          aria-label="Quem está usando este aparelho"
        >
          {(
            [
              {
                id: 'david' as IndividualPersonId | null,
                title: davidProfile?.name || 'David',
                description: 'Pré-seleciona este perfil e seu cartão',
              },
              {
                id: 'ana' as IndividualPersonId | null,
                title: anaProfile?.name || 'Ana',
                description: 'Pré-seleciona este perfil e seu cartão',
              },
              {
                id: null as IndividualPersonId | null,
                title: 'Casal (Sem padrão)',
                description: 'Abre novos lançamentos como Casal',
              },
            ] as const
          ).map((option) => {
            const active = deviceOwner === option.id;
            return (
              <button
                key={String(option.id)}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => setDeviceOwner(option.id)}
                className={`text-left px-4 py-3.5 rounded-xl border transition-colors cursor-pointer ${
                  active
                    ? 'border-teal-700 dark:border-teal-500 bg-teal-50/70 dark:bg-teal-950/30'
                    : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 bg-white dark:bg-slate-950/40'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {option.title}
                  </span>
                  {active && (
                    <span className="text-xs font-medium text-teal-700 dark:text-teal-400">
                      Ativo
                    </span>
                  )}
                </div>
                <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  {option.description}
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Section 0B: Preferências de Navegação (Mês padrão ao abrir o site) */}
      <section className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6 space-y-4">
        <div>
          <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Mês padrão ao abrir o site
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Define em qual mês o painel financeiro abre automaticamente ao carregar o aplicativo
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3" role="radiogroup" aria-label="Mês padrão ao abrir o site">
          {(
            [
              {
                id: 'next_month' as DefaultMonthMode,
                title: 'Próximo mês (Planejamento)',
                description: `Padrão · Abre em ${MONTHS_FULL[nextMonthPreview.month]} de ${nextMonthPreview.year}`,
              },
              {
                id: 'current_month' as DefaultMonthMode,
                title: 'Mês atual',
                description: `Abre em ${MONTHS_FULL[currentMonthPreview.month]} de ${currentMonthPreview.year}`,
              },
            ] as const
          ).map((option) => {
            const active = state.defaultMonthMode === option.id;
            return (
              <button
                key={option.id}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => updateDefaultMonthMode(option.id)}
                className={`text-left px-4 py-3.5 rounded-xl border transition-colors cursor-pointer ${
                  active
                    ? 'border-teal-700 dark:border-teal-500 bg-teal-50/70 dark:bg-teal-950/30'
                    : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 bg-white dark:bg-slate-950/40'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {option.title}
                  </span>
                  {active && (
                    <span className="text-xs font-medium text-teal-700 dark:text-teal-400">
                      Selecionado
                    </span>
                  )}
                </div>
                <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  {option.description}
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Section 1: Perfis do Casal */}
      <section className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6 space-y-4">
        <div>
          <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Perfis do Casal
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Os nomes configurados aqui aparecem nos filtros, cartões e lançamentos
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="flex items-end gap-2">
            <div className="flex-1">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Perfil 1
              </label>
              <input
                type="text"
                value={davidInput}
                onChange={(e) => setDavidInput(e.target.value)}
                className="w-full px-3.5 py-2 rounded-lg text-sm bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-teal-600"
              />
            </div>
            <button
              type="button"
              onClick={() => handleSaveProfile('david', davidInput)}
              className="px-3.5 py-2 rounded-lg text-xs font-medium bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 hover:opacity-90 transition-opacity cursor-pointer"
            >
              Salvar
            </button>
          </div>

          <div className="flex items-end gap-2">
            <div className="flex-1">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Perfil 2
              </label>
              <input
                type="text"
                value={anaInput}
                onChange={(e) => setAnaInput(e.target.value)}
                className="w-full px-3.5 py-2 rounded-lg text-sm bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-teal-600"
              />
            </div>
            <button
              type="button"
              onClick={() => handleSaveProfile('ana', anaInput)}
              className="px-3.5 py-2 rounded-lg text-xs font-medium bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 hover:opacity-90 transition-opacity cursor-pointer"
            >
              Salvar
            </button>
          </div>
        </div>
      </section>

      {/* Section 2: Categorias & Tetos Mensais */}
      <section className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Categorias e Tetos Mensais
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Defina o valor esperado mensal por categoria para ativar os alertas no gráfico Orçado × Gasto
            </p>
          </div>
          <div className="text-xs font-mono tabular-nums text-slate-600 dark:text-slate-300">
            Orçamento somado: <strong className="text-slate-900 dark:text-slate-100">{formatBRL(totalMonthlyBudget)}</strong>
          </div>
        </div>

        {/* Add Category Form */}
        <form
          onSubmit={handleCreateCategory}
          className="grid grid-cols-1 sm:grid-cols-12 gap-3 pb-4 border-b border-slate-200 dark:border-slate-800"
        >
          <div className="sm:col-span-5">
            <input
              type="text"
              value={newCatName}
              onChange={(e) => setNewCatName(e.target.value)}
              placeholder="Nova categoria (ex.: Pets, Viagem)"
              className="w-full px-3.5 py-2 rounded-lg text-sm bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-teal-600"
            />
          </div>
          <div className="sm:col-span-3">
            <input
              type="text"
              inputMode="decimal"
              value={newCatBudget}
              onChange={(e) => setNewCatBudget(e.target.value)}
              placeholder="Teto mensal (R$)"
              className="w-full px-3.5 py-2 rounded-lg text-sm font-mono tabular-nums bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-teal-600"
            />
          </div>
          <div className="sm:col-span-2 flex items-center gap-1.5">
            <select
              value={newCatColor}
              onChange={(e) => setNewCatColor(e.target.value)}
              aria-label="Cor da categoria"
              className="w-full px-2.5 py-2 rounded-lg text-xs bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100"
            >
              {COLOR_SWATCHES.map((hex, i) => (
                <option key={hex} value={hex}>
                  Cor {i + 1}
                </option>
              ))}
            </select>
          </div>
          <div className="sm:col-span-2">
            <button
              type="submit"
              className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium text-white bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 transition-colors cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Adicionar</span>
            </button>
          </div>
        </form>

        {/* Categories List */}
        <div className="divide-y divide-slate-200 dark:divide-slate-800">
          {state.categories.map((cat) => {
            const isEditing = editingCatId === cat.id;
            return (
              <div
                key={cat.id}
                className="py-3 flex flex-wrap items-center justify-between gap-3"
              >
                {isEditing ? (
                  <div className="flex flex-wrap items-center gap-2 flex-1">
                    <input
                      type="text"
                      value={editCatName}
                      onChange={(e) => setEditCatName(e.target.value)}
                      className="flex-1 min-w-[160px] px-3 py-1.5 rounded-lg text-sm bg-white dark:bg-slate-950 border border-teal-600 text-slate-900 dark:text-slate-100"
                    />
                    <input
                      type="text"
                      inputMode="decimal"
                      value={editCatBudget}
                      onChange={(e) => setEditCatBudget(e.target.value)}
                      placeholder="0,00"
                      className="w-36 px-3 py-1.5 rounded-lg text-sm font-mono tabular-nums bg-white dark:bg-slate-950 border border-teal-600 text-slate-900 dark:text-slate-100"
                    />
                    <button
                      type="button"
                      onClick={() => saveEditCategory(cat.id)}
                      aria-label="Confirmar edição"
                      className="p-2 rounded-lg bg-teal-700 text-white hover:bg-teal-800 cursor-pointer"
                    >
                      <Check className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingCatId(null)}
                      aria-label="Cancelar edição"
                      className="p-2 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ) : (
                  <>
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className="w-2.5 h-2.5 rounded-sm shrink-0"
                        style={{ backgroundColor: cat.color }}
                      />
                      <span className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                        {cat.name}
                      </span>
                    </div>

                    <div className="flex items-center gap-4 shrink-0">
                      <span className="text-xs font-mono tabular-nums text-slate-600 dark:text-slate-300">
                        {cat.monthlyBudget > 0
                          ? `Teto: ${formatBRL(cat.monthlyBudget)}`
                          : 'Sem teto definido'}
                      </span>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => startEditCategory(cat)}
                          aria-label={`Editar categoria ${cat.name}`}
                          className="p-1.5 rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteCatTarget(cat)}
                          aria-label={`Excluir categoria ${cat.name}`}
                          className="p-1.5 rounded-md text-slate-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* Section 3: Cartões de Crédito */}
      <section className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6 space-y-5">
        <div>
          <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Cartões de Crédito
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Gerencie titular, dia de fechamento e dia de vencimento das faturas
          </p>
        </div>

        {/* Add / Edit Card Form */}
        <form
          onSubmit={handleSaveCard}
          className="grid grid-cols-2 sm:grid-cols-12 gap-3 pb-4 border-b border-slate-200 dark:border-slate-800"
        >
          <div className="col-span-2 sm:col-span-3">
            <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
              Nome do Cartão
            </label>
            <input
              type="text"
              value={cardName}
              onChange={(e) => setCardName(e.target.value)}
              placeholder="Ex.: Nubank David"
              className="w-full px-3 py-2 rounded-lg text-sm bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-teal-600"
            />
          </div>
          <div className="col-span-2 sm:col-span-2">
            <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
              Titular
            </label>
            <select
              value={cardHolder}
              onChange={(e) => setCardHolder(e.target.value as IndividualPersonId)}
              className="w-full px-3 py-2 rounded-lg text-sm bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-teal-600"
            >
              <option value="david">{davidProfile?.name || 'David'}</option>
              <option value="ana">{anaProfile?.name || 'Ana'}</option>
            </select>
          </div>
          <div className="col-span-1 sm:col-span-2">
            <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
              Dia Fechamento
            </label>
            <input
              type="number"
              min={1}
              max={31}
              value={cardClosingDay}
              onChange={(e) => setCardClosingDay(Number(e.target.value) || 1)}
              className="w-full px-2.5 py-2 rounded-lg text-sm font-mono bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100"
            />
          </div>
          <div className="col-span-1 sm:col-span-2">
            <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
              Dia Vencimento
            </label>
            <input
              type="number"
              min={1}
              max={31}
              value={cardDueDay}
              onChange={(e) => setCardDueDay(Number(e.target.value) || 1)}
              className="w-full px-2.5 py-2 rounded-lg text-sm font-mono bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100"
            />
          </div>
          <div className="col-span-2 sm:col-span-3 flex items-end gap-2">
            <button
              type="submit"
              className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium text-white bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 transition-colors cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{editingCardId ? 'Atualizar' : 'Adicionar Cartão'}</span>
            </button>
            {editingCardId && (
              <button
                type="button"
                onClick={() => {
                  setEditingCardId(null);
                  setCardName('');
                }}
                className="px-3 py-2 rounded-lg text-xs font-medium text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                Cancelar
              </button>
            )}
          </div>
        </form>

        {/* Cards List */}
        <div className="divide-y divide-slate-200 dark:divide-slate-800">
          {state.cards.map((card) => {
            const holderName =
              card.holderId === 'david'
                ? davidProfile?.name || 'David'
                : anaProfile?.name || 'Ana';
            return (
              <div
                key={card.id}
                className="py-3 flex flex-wrap items-center justify-between gap-3"
              >
                <div className="flex items-center gap-3">
                  <CreditCardIcon className="w-4 h-4 text-slate-400 shrink-0" />
                  <div>
                    <div className="text-sm font-medium text-slate-900 dark:text-slate-100">
                      {card.name}
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400">
                      Titular: {holderName} · Fecha dia {card.closingDay} · Vence dia{' '}
                      {card.dueDay}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => startEditCard(card)}
                    aria-label={`Editar cartão ${card.name}`}
                    className="p-1.5 rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleteCardTarget(card)}
                    aria-label={`Excluir cartão ${card.name}`}
                    className="p-1.5 rounded-md text-slate-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Section 4: Backup & Exportação */}
      <section className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6 space-y-4">
        <div>
          <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Sincronização, Backup e Exportação
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            {isSupabaseEnabled
              ? `Sincronização em tempo real via Supabase (${syncStatus === 'synced' ? 'conectado' : syncStatus === 'syncing' ? 'sincronizando' : 'verificando conexão'}) · Household: ${HOUSEHOLD_ID}.`
              : 'Operando em Modo Local (localStorage). Configure VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY para ativar sincronização em tempo real entre dispositivos.'}
          </p>
        </div>

        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            onClick={exportJson}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg text-xs font-medium border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <Download className="w-4 h-4" />
            <span>Exportar Backup (.json)</span>
          </button>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg text-xs font-medium border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <Upload className="w-4 h-4" />
            <span>Importar Backup (.json)</span>
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            onChange={handleImportFile}
            className="hidden"
          />

          <button
            type="button"
            onClick={exportCsv}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg text-xs font-medium border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <FileSpreadsheet className="w-4 h-4" />
            <span>Exportar Relatório (.csv)</span>
          </button>

          <button
            type="button"
            onClick={() => setClearModalOpen(true)}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg text-xs font-medium border border-red-200 dark:border-red-900/70 text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors cursor-pointer"
          >
            <Trash2 className="w-4 h-4" />
            <span>Limpar todos os dados</span>
          </button>
        </div>
      </section>

      {/* Modals */}
      <ConfirmModal
        isOpen={Boolean(deleteCatTarget)}
        title="Excluir categoria"
        description={`Deseja excluir a categoria "${deleteCatTarget?.name}"? Lançamentos existentes não serão apagados.`}
        confirmLabel="Excluir"
        danger
        onConfirm={() => {
          if (deleteCatTarget) deleteCategory(deleteCatTarget.id);
          setDeleteCatTarget(null);
        }}
        onCancel={() => setDeleteCatTarget(null)}
      />

      <ConfirmModal
        isOpen={Boolean(deleteCardTarget)}
        title="Excluir cartão"
        description={`Deseja excluir o cartão "${deleteCardTarget?.name}"?`}
        confirmLabel="Excluir"
        danger
        onConfirm={() => {
          if (deleteCardTarget) deleteCard(deleteCardTarget.id);
          setDeleteCardTarget(null);
        }}
        onCancel={() => setDeleteCardTarget(null)}
      />

      <ConfirmModal
        isOpen={clearModalOpen}
        title="Limpar todos os dados"
        description="Esta ação apagará permanentemente todos os lançamentos, contas fixas, investimentos, metas e restaurará as categorias e cartões padrão. Deseja continuar?"
        confirmLabel="Sim, limpar tudo"
        danger
        onConfirm={() => {
          clearAllData();
          setClearModalOpen(false);
        }}
        onCancel={() => setClearModalOpen(false)}
      />
    </div>
  );
}
