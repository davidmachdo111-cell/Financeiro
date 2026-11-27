import { X } from 'lucide-react';
import { EditScope } from '../types/finance';

interface ScopeConfirmModalProps {
  isOpen: boolean;
  mode: 'edit' | 'delete';
  kind: 'installment' | 'recurring';
  itemTitle: string;
  onSelect: (scope: EditScope) => void;
  onCancel: () => void;
}

export function ScopeConfirmModal({
  isOpen,
  mode,
  kind,
  itemTitle,
  onSelect,
  onCancel,
}: ScopeConfirmModalProps) {
  if (!isOpen) return null;

  const isDelete = mode === 'delete';
  const unitSingular = kind === 'installment' ? 'esta parcela' : 'este mês';
  const unitFuture =
    kind === 'installment'
      ? 'Esta parcela e as futuras'
      : 'Este mês e os próximos meses';
  const unitAll =
    kind === 'installment'
      ? 'Todas as parcelas desta compra'
      : 'Todos os meses desta recorrência';

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800">
          <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            {isDelete ? 'Excluir lançamento vinculado' : 'Aplicar alteração em série'}
          </h3>
          <button
            type="button"
            onClick={onCancel}
            aria-label="Fechar"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-4">
          <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            <strong className="font-semibold text-slate-900 dark:text-slate-100">
              {itemTitle}
            </strong>{' '}
            faz parte de uma série{' '}
            {kind === 'installment' ? 'parcelada' : 'recorrente'}. Como deseja{' '}
            {isDelete ? 'excluir' : 'aplicar esta alteração'}?
          </p>

          <div className="space-y-2">
            <button
              type="button"
              onClick={() => onSelect('single')}
              className="w-full text-left px-4 py-3 rounded-xl border border-slate-200 dark:border-slate-800 hover:border-teal-600 dark:hover:border-teal-500 hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors"
            >
              <div className="text-sm font-medium text-slate-900 dark:text-slate-100">
                Aplicar apenas a {unitSingular}
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Mantém meses anteriores e futuros intactos.
              </div>
            </button>

            <button
              type="button"
              onClick={() => onSelect('future')}
              className="w-full text-left px-4 py-3 rounded-xl border border-slate-200 dark:border-slate-800 hover:border-teal-600 dark:hover:border-teal-500 hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors"
            >
              <div className="text-sm font-medium text-slate-900 dark:text-slate-100">
                {unitFuture}
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Preserva o histórico já passado.
              </div>
            </button>

            <button
              type="button"
              onClick={() => onSelect('all')}
              className={`w-full text-left px-4 py-3 rounded-xl border transition-colors ${
                isDelete
                  ? 'border-red-200 dark:border-red-900/60 hover:border-red-500 hover:bg-red-50/70 dark:hover:bg-red-950/30'
                  : 'border-slate-200 dark:border-slate-800 hover:border-teal-600 dark:hover:border-teal-500 hover:bg-slate-50 dark:hover:bg-slate-800/60'
              }`}
            >
              <div
                className={`text-sm font-medium ${
                  isDelete
                    ? 'text-red-700 dark:text-red-400'
                    : 'text-slate-900 dark:text-slate-100'
                }`}
              >
                {unitAll}
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Afeta todos os meses vinculados à série.
              </div>
            </button>
          </div>
        </div>

        <div className="px-6 py-3 bg-slate-50 dark:bg-slate-900/60 border-t border-slate-200 dark:border-slate-800 flex justify-end">
          <button
            type="button"
            onClick={onCancel}
            className="px-4 py-2 text-sm font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white transition-colors"
          >
            Cancelar
          </button>
        </div>
      </div>
    </div>
  );
}

interface ConfirmModalProps {
  isOpen: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  danger?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmModal({
  isOpen,
  title,
  description,
  confirmLabel = 'Confirmar',
  danger = false,
  onConfirm,
  onCancel,
}: ConfirmModalProps) {
  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800">
          <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            {title}
          </h3>
          <button
            type="button"
            onClick={onCancel}
            aria-label="Fechar"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-6">
          <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            {description}
          </p>
        </div>
        <div className="px-6 py-3.5 bg-slate-50 dark:bg-slate-900/60 border-t border-slate-200 dark:border-slate-800 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onCancel}
            className="px-4 py-2 rounded-lg text-sm font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800 transition-colors"
          >
            Cancelar
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className={`px-4 py-2 rounded-lg text-sm font-medium text-white transition-colors ${
              danger
                ? 'bg-red-600 hover:bg-red-700'
                : 'bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500'
            }`}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
