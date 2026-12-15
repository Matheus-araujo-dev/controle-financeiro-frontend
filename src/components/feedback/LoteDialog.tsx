import { useEffect, useRef, useState } from 'react';
import { ConfirmDialog } from './ConfirmDialog';
import type { ItemLoteResponse, LoteResponse } from '../../services/http/lote-api';
import type { ButtonVariant } from '../ui/Button';

type Etapa = 'simulando' | 'previa' | 'executando' | 'concluido' | 'falha';

type LoteDialogProps = {
  open: boolean;
  titulo: string;
  /** Verbo da ação, usado no botão e no resumo (ex.: "Excluir"). */
  acao: string;
  /** Rótulo de cada item, na mesma ordem enviada à API. */
  rotulos: string[];
  /** Chama a API: `simular=true` faz a prévia, `false` executa de fato. */
  executar: (simular: boolean) => Promise<LoteResponse>;
  confirmVariant?: ButtonVariant;
  onClose: () => void;
  /** Chamado depois da execução (com a operação, para oferecer "Desfazer"). */
  onConcluido?: (resultado: LoteResponse) => void;
};

const STATUS_ROTULO: Record<ItemLoteResponse['status'], { texto: string; classe: string; icone: string }> = {
  ok: { texto: 'OK', classe: 'text-primary', icone: 'check_circle' },
  recusado: { texto: 'Recusado', classe: 'text-warning', icone: 'block' },
  erro: { texto: 'Erro', classe: 'text-error', icone: 'error' }
};

function resumo(resultado: LoteResponse, simulado: boolean) {
  const partes = [`${resultado.ok} de ${resultado.total} ${simulado ? 'podem ser processados' : 'processados'}`];
  if (resultado.recusados > 0) partes.push(`${resultado.recusados} recusado(s)`);
  if (resultado.erros > 0) partes.push(`${resultado.erros} com erro`);
  return partes.join(' · ');
}

export function ListaResultadoLote({ resultado, rotulos }: { resultado: LoteResponse; rotulos: string[] }) {
  return (
    <ul data-testid="lote-itens" className="max-h-64 space-y-2 overflow-y-auto rounded-2xl border border-on-surface/5 bg-surface-container p-3">
      {resultado.itens.map((item) => {
        const status = STATUS_ROTULO[item.status];
        return (
          <li key={item.indice} data-status={item.status} className="flex items-start gap-2 text-sm">
            <span aria-hidden="true" className={`material-symbols-outlined mt-0.5 text-base ${status.classe}`}>{status.icone}</span>
            <div className="min-w-0 flex-1">
              <p className="break-words font-semibold text-on-surface">
                {rotulos[item.indice] ?? `Item ${item.indice + 1}`}
                <span className={`ml-2 text-xs font-bold ${status.classe}`}>{status.texto}</span>
              </p>
              {item.motivo ? <p className="break-words text-xs text-on-surface-variant">{item.motivo}</p> : null}
              {item.detalhe ? <p className="break-words text-xs text-on-surface-variant">{item.detalhe}</p> : null}
            </div>
          </li>
        );
      })}
    </ul>
  );
}

/**
 * Confirmação única de uma operação em lote: abre com a prévia (simulação, nada é gravado), mostra
 * o resumo e o resultado por item, executa ao confirmar e exibe o relatório final por item.
 */
export function LoteDialog({ open, titulo, acao, rotulos, executar, confirmVariant = 'primary', onClose, onConcluido }: LoteDialogProps) {
  const [etapa, setEtapa] = useState<Etapa>('simulando');
  const [resultado, setResultado] = useState<LoteResponse | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const executarRef = useRef(executar);
  executarRef.current = executar;

  useEffect(() => {
    if (!open) return;
    let ativo = true;
    setEtapa('simulando');
    setResultado(null);
    setErro(null);
    executarRef
      .current(true)
      .then((previa) => {
        if (!ativo) return;
        setResultado(previa);
        setEtapa('previa');
      })
      .catch((error: unknown) => {
        if (!ativo) return;
        setErro(error instanceof Error ? error.message : 'Falha ao simular a operação.');
        setEtapa('falha');
      });
    return () => {
      ativo = false;
    };
  }, [open]);

  const confirmar = () => {
    if (etapa === 'concluido' || etapa === 'falha') {
      onClose();
      return;
    }
    if (etapa !== 'previa') return;
    setEtapa('executando');
    executar(false)
      .then((final) => {
        setResultado(final);
        setEtapa('concluido');
        onConcluido?.(final);
      })
      .catch((error: unknown) => {
        setErro(error instanceof Error ? error.message : 'Falha ao executar a operação.');
        setEtapa('falha');
      });
  };

  const nadaAProcessar = etapa === 'previa' && resultado !== null && resultado.ok === 0;
  const terminou = etapa === 'concluido' || etapa === 'falha';

  let corpo: string;
  if (etapa === 'simulando') corpo = `Verificando ${rotulos.length} item(ns)…`;
  else if (etapa === 'falha') corpo = erro ?? 'Falha na operação.';
  else if (resultado) corpo = resumo(resultado, etapa !== 'concluido');
  else corpo = '';

  return (
    <ConfirmDialog
      open={open}
      title={terminou ? `${titulo}: resultado` : titulo}
      eyebrow={terminou ? 'Relatório' : 'Operação em lote'}
      icon={etapa === 'falha' ? 'error' : 'checklist'}
      body={<span data-testid="lote-resumo">{corpo}</span>}
      confirmLabel={terminou ? 'Fechar' : `${acao} ${resultado?.ok ?? ''}`.trim()}
      cancelLabel={terminou ? 'Fechar' : 'Cancelar'}
      confirmVariant={terminou ? 'primary' : confirmVariant}
      loading={etapa === 'simulando' || etapa === 'executando'}
      confirmDisabled={nadaAProcessar}
      onClose={onClose}
      onConfirm={confirmar}
    >
      {resultado ? <ListaResultadoLote resultado={resultado} rotulos={rotulos} /> : null}
    </ConfirmDialog>
  );
}
