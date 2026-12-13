import { ChoiceDialog } from '../../../components/feedback/ChoiceDialog';
import { formatCurrencyBRL } from '../../../shared/currency';
import { formatDateBR } from '../../../shared/date';
import type { DuplicateItemSummary } from '../financial-rules';

type Props = {
  open: boolean;
  loading: boolean;
  duplicates?: DuplicateItemSummary[];
  onConfirm: () => void;
  onCancel: () => void;
};

function statusColor(statusCodigo: string) {
  if (statusCodigo === 'LIQUIDADA') return 'text-primary bg-primary/10';
  if (statusCodigo === 'VENCIDA') return 'text-error bg-error/10';
  return 'text-warning bg-warning/10';
}

export function DuplicateAlertModal({ open, loading, duplicates = [], onConfirm, onCancel }: Props) {
  return (
    <ChoiceDialog
      open={open}
      size="md"
      tone="warning"
      icon="warning"
      eyebrow="Possível duplicata"
      title="Lançamento similar encontrado"
      panelBorderClassName="border-warning/20"
      onClose={onCancel}
      closeLabel="Cancelar"
      busy={loading}
      actions={[{ label: 'Criar mesmo assim', variant: 'primary', onClick: onConfirm, loading }]}
    >
      <p className="mb-4 text-sm text-on-surface-variant">
        {duplicates.length === 1
          ? 'Já existe um lançamento com a mesma descrição, vencimento e valor. Deseja criar mesmo assim?'
          : `Existem ${duplicates.length} lançamentos similares com a mesma descrição e vencimento. Deseja criar mesmo assim?`}
      </p>

      {duplicates.length > 0 && (
        <div className="mb-6 space-y-2">
          {duplicates.map((item) => (
            <div
              key={item.id}
              className="rounded-2xl border border-on-surface/6 bg-surface-container p-3"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="truncate text-sm font-bold text-on-surface">{item.descricao}</p>
                  <p className="mt-0.5 truncate text-xs text-on-surface-variant">{item.pessoaNome}</p>
                </div>
                <span className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ${statusColor(item.statusCodigo)}`}>
                  {item.statusNome}
                </span>
              </div>
              <div className="mt-2 flex items-center justify-between gap-2">
                <span className="text-xs text-on-surface-variant">
                  Venc. {formatDateBR(item.dataVencimento)}
                </span>
                <span className="text-sm font-bold text-on-surface">
                  {formatCurrencyBRL(item.valorLiquido)}
                </span>
              </div>
            </div>
          ))}
        </div>
      )}

    </ChoiceDialog>
  );
}
