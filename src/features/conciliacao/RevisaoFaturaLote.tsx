import { useState } from 'react';
import { ComboBox } from '../../components/forms/ComboBox';
import { DateInput } from '../../components/forms/DateInput';
import { Button } from '../../components/ui/Button';
import { pluralize } from '../../shared/format';
import { temCamposLote, VINCULO_IGNORAR, VINCULO_NOVO, type CamposLote } from './conciliacao-fatura-revisao';
import type { OpcoesConciliacao } from './RevisaoFaturaCampos';

type Props = {
  /** Quantos itens pendentes estão visíveis (aba + busca): é neles que o lote é aplicado. */
  quantidade: number;
  options: OpcoesConciliacao;
  disabled: boolean;
  /** Mostra os campos de reembolso já abertos (há linha com reembolso na fatura). */
  reembolsoAberto: boolean;
  onApply: (campos: CamposLote, soVazios: boolean) => void;
};

const SIM_NAO = [
  { value: 'sim', label: 'Sim' },
  { value: 'nao', label: 'Não' }
];

function Rotulo({ texto, children }: { texto: string; children: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <p className="mb-1 text-eyebrow font-bold uppercase tracking-wider text-on-surface-variant">{texto}</p>
      {children}
    </div>
  );
}

/**
 * Preenchimento em lote: vários campos de uma vez (pagador + recebedor + conta gerencial…),
 * aplicados numa única ação aos itens visíveis na lista.
 */
export function RevisaoFaturaLote({ quantidade, options, disabled, reembolsoAberto, onApply }: Props) {
  const [campos, setCampos] = useState<CamposLote>({});
  const [soVazios, setSoVazios] = useState(false);
  const [maisCampos, setMaisCampos] = useState(reembolsoAberto);
  const definir = (patch: CamposLote) => setCampos((atual) => ({ ...atual, ...patch }));
  const texto = (valor: string) => valor || undefined;
  const pronto = temCamposLote(campos) && quantidade > 0;

  return (
    <section aria-label="Preencher em lote" className="space-y-3 rounded-2xl border border-on-surface/8 bg-surface-container-low p-3 sm:p-4">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Rotulo texto="Pagador">
          <ComboBox compact clearable aria-label="Pagador em lote" value={campos.pagadorId ?? ''} disabled={disabled} options={options.pagadores} onChange={(v) => definir({ pagadorId: texto(v) })} />
        </Rotulo>
        <Rotulo texto="Recebedor">
          <ComboBox compact clearable aria-label="Recebedor em lote" value={campos.recebedorId ?? ''} disabled={disabled} options={options.recebedores} onChange={(v) => definir({ recebedorId: texto(v) })} />
        </Rotulo>
        <Rotulo texto="Conta gerencial">
          <ComboBox compact clearable aria-label="Conta gerencial em lote" value={campos.contaGerencialId ?? ''} disabled={disabled} options={options.despesas} onChange={(v) => definir({ contaGerencialId: texto(v) })} />
        </Rotulo>
      </div>
      {maisCampos && (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <Rotulo texto="O que fazer">
            <ComboBox
              compact
              clearable
              aria-label="Destino em lote"
              value={campos.vinculo ?? ''}
              disabled={disabled}
              placeholder="Manter como está"
              options={[
                { value: VINCULO_NOVO, label: 'Criar novo lançamento' },
                { value: VINCULO_IGNORAR, label: 'Ignorar item' }
              ]}
              onChange={(v) => definir({ vinculo: v === VINCULO_NOVO || v === VINCULO_IGNORAR ? v : undefined })}
            />
          </Rotulo>
          <Rotulo texto="Gerar reembolso">
            <ComboBox
              compact
              clearable
              aria-label="Gerar reembolso em lote"
              value={campos.gerarReembolso === undefined ? '' : campos.gerarReembolso ? 'sim' : 'nao'}
              disabled={disabled}
              placeholder="Manter como está"
              options={SIM_NAO}
              onChange={(v) => definir({ gerarReembolso: v ? v === 'sim' : undefined })}
            />
          </Rotulo>
          <Rotulo texto="Quem devolve">
            <ComboBox compact clearable aria-label="Pagador do reembolso em lote" value={campos.reembolsoPagadorId ?? ''} disabled={disabled} options={options.pagadores} onChange={(v) => definir({ reembolsoPagadorId: texto(v) })} />
          </Rotulo>
          <Rotulo texto="Forma de recebimento">
            <ComboBox compact clearable aria-label="Forma do reembolso em lote" value={campos.reembolsoFormaPagamentoId ?? ''} disabled={disabled} options={options.formas} onChange={(v) => definir({ reembolsoFormaPagamentoId: texto(v) })} />
          </Rotulo>
          <Rotulo texto="Vencimento do reembolso">
            <DateInput compact ariaLabel="Vencimento do reembolso em lote" value={campos.reembolsoVencimento ?? ''} disabled={disabled} onChange={(v) => definir({ reembolsoVencimento: texto(v) })} />
          </Rotulo>
          <Rotulo texto="Conta de receita">
            <ComboBox compact clearable aria-label="Conta de receita em lote" value={campos.reembolsoContaGerencialId ?? ''} disabled={disabled} options={options.receitas} onChange={(v) => definir({ reembolsoContaGerencialId: texto(v) })} />
          </Rotulo>
        </div>
      )}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <Button
          size="sm"
          disabled={disabled || !pronto}
          onClick={() => {
            onApply(campos, soVazios);
            setCampos({});
          }}
        >
          Aplicar a {pluralize(quantidade, 'item visível', 'itens visíveis')}
        </Button>
        <label className="flex min-h-10 cursor-pointer items-center gap-2 text-sm text-on-surface">
          <input type="checkbox" className="h-4 w-4 accent-primary" checked={soVazios} disabled={disabled} onChange={(e) => setSoVazios(e.target.checked)} />
          Só preencher o que está vazio
        </label>
        <Button size="sm" variant="ghost" aria-expanded={maisCampos} onClick={() => setMaisCampos((v) => !v)}>
          {maisCampos ? 'Menos campos' : 'Mais campos (ignorar, reembolso)'}
        </Button>
      </div>
      <p className="text-xs text-on-surface-variant">
        Vale para os itens da aba e da busca atuais. Pagador, recebedor e conta gerencial entram só em itens que criam lançamento.
      </p>
    </section>
  );
}
