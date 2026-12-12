import { ChoiceDialog } from '../../../components/feedback/ChoiceDialog';

type Props = {
  open: boolean;
  loading: boolean;
  message: string | null;
  onConfirm: () => void;
  onCancel: () => void;
};

export function FaturaIndisponivelModal({ open, loading, message, onConfirm, onCancel }: Props) {
  return (
    <ChoiceDialog
      open={open}
      size="md"
      tone="warning"
      icon="lock"
      eyebrow="Fatura indisponível"
      title="Fatura fechada ou liquidada"
      panelBorderClassName="border-warning/20"
      onClose={onCancel}
      closeLabel="Descartar"
      busy={loading}
      actions={[{ label: 'Incluir na próxima fatura', variant: 'primary', onClick: onConfirm, loading }]}
    >
      <p className="mb-6 text-sm text-on-surface-variant">
        {message ?? 'A fatura desta competência já está fechada ou liquidada.'}
      </p>
    </ChoiceDialog>
  );
}
