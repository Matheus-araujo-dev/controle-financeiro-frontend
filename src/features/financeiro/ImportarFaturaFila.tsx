import { useId, useState, type FormEvent } from 'react';
import { Button } from '../../components/ui/Button';
import { formatDateBR } from '../../shared/date';
import { formatCurrencyBRL } from '../../shared/currency';
import { pluralize } from '../../shared/format';
import type { EtapaImportacaoFatura, ImportacaoFatura, RetomarImportacaoFatura } from '../../types/conciliacao-fatura';
import { descreverCartao, foiCancelada, type ItemFilaImportacao } from './useImportarFatura';

const ETAPAS: { etapa: EtapaImportacaoFatura; rotulo: string; andamento: string }[] = [
  { etapa: 'fila', rotulo: 'Na fila', andamento: 'Aguardando a vez na fila…' },
  { etapa: 'leitura', rotulo: 'Leitura', andamento: 'Lendo os lançamentos do arquivo. PDFs com imagem podem levar alguns minutos.' },
  { etapa: 'deteccao', rotulo: 'Cartão e fatura', andamento: 'Identificando o cartão e a fatura…' },
  { etapa: 'sugestoes', rotulo: 'Sugestões', andamento: 'Preenchendo as sugestões de cada lançamento…' }
];

function Etapas({ etapa }: { etapa: EtapaImportacaoFatura }) {
  const atual = Math.max(0, ETAPAS.findIndex((x) => x.etapa === etapa));
  return (
    <div className="space-y-2">
      <ol className="grid grid-cols-4 gap-1.5" aria-label="Etapas do processamento">
        {ETAPAS.map((x, index) => {
          const estado = index < atual ? 'feita' : index === atual ? 'atual' : 'pendente';
          return (
            <li key={x.etapa} aria-current={estado === 'atual' ? 'step' : undefined} className="min-w-0">
              <div
                className={`h-1.5 rounded-full ${estado === 'feita' ? 'bg-primary' : estado === 'atual' ? 'animate-pulse bg-primary/60' : 'bg-on-surface/10'}`}
              />
              <span
                className={`mt-1 block truncate text-eyebrow font-semibold ${estado === 'pendente' ? 'text-on-surface-variant' : 'text-on-surface'}`}
              >
                {x.rotulo}
                {estado === 'feita' && <span className="sr-only"> (concluída)</span>}
              </span>
            </li>
          );
        })}
      </ol>
      <p role="status" className="text-sm text-on-surface-variant">
        {ETAPAS[atual].andamento}
      </p>
    </div>
  );
}

function EscolherCartao({
  importacao,
  ocupado,
  onEscolher
}: {
  importacao: ImportacaoFatura;
  ocupado: boolean;
  onEscolher: (cartaoId: string) => void;
}) {
  const ambiguidade = importacao.ambiguidade;
  const titulo = useId();
  return (
    <div className="space-y-3" role="group" aria-labelledby={titulo}>
      <p id={titulo} className="text-sm font-semibold text-on-surface">
        {ambiguidade?.mensagem || 'De qual cartão é esta fatura?'}
      </p>
      {!!ambiguidade?.finaisNoArquivo.length && (
        <p className="text-xs text-on-surface-variant">
          {ambiguidade.finaisNoArquivo.length === 1 ? 'Final lido no arquivo' : 'Finais lidos no arquivo'}: {ambiguidade.finaisNoArquivo.join(', ')}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        {(ambiguidade?.cartoes ?? []).map((cartao) => (
          <Button
            key={cartao.id}
            variant="secondary"
            disabled={ocupado}
            onClick={() => onEscolher(cartao.id)}
            icon={
              <span aria-hidden="true" className="material-symbols-outlined text-lg">
                credit_card
              </span>
            }
          >
            {descreverCartao(cartao)}
          </Button>
        ))}
      </div>
      {!ambiguidade?.cartoes.length && (
        <p className="text-sm text-on-surface-variant">Nenhum cartão ativo encontrado. Cadastre o cartão e envie o arquivo de novo.</p>
      )}
    </div>
  );
}

function PedirSenha({ importacao, ocupado, onEnviar }: { importacao: ImportacaoFatura; ocupado: boolean; onEnviar: (senha: string) => void }) {
  const [senha, setSenha] = useState('');
  const campo = useId();
  const ajuda = useId();
  const invalida = importacao.erro?.codigo === 'PDF_SENHA_INVALIDA';
  function enviar(event: FormEvent) {
    event.preventDefault();
    if (senha) onEnviar(senha);
  }
  return (
    <form className="space-y-2" onSubmit={enviar}>
      <label htmlFor={campo} className="block text-sm font-semibold text-on-surface">
        Este PDF é protegido. Qual é a senha?
      </label>
      <div className="flex flex-wrap items-start gap-2">
        <input
          id={campo}
          type="password"
          autoComplete="off"
          autoFocus
          maxLength={128}
          value={senha}
          disabled={ocupado}
          aria-invalid={invalida || undefined}
          aria-describedby={ajuda}
          onChange={(e) => setSenha(e.target.value)}
          className={`h-11 min-w-0 flex-1 rounded-xl border bg-surface-container px-3 text-sm text-on-surface outline-none focus-visible:ring-2 focus-visible:ring-primary/40 sm:max-w-xs ${
            invalida ? 'border-error/60' : 'border-on-surface/12'
          }`}
        />
        <Button type="submit" disabled={ocupado || !senha} loading={ocupado}>
          Abrir PDF
        </Button>
      </div>
      <p id={ajuda} className={`text-xs ${invalida ? 'text-error' : 'text-on-surface-variant'}`} role={invalida ? 'alert' : undefined}>
        {invalida
          ? `${importacao.erro?.mensagem || 'A senha informada não abre o PDF.'} Tente de novo.`
          : 'Em geral são os primeiros dígitos do CPF. A senha só abre o arquivo e não fica salva.'}
      </p>
    </form>
  );
}

function ResumoConcluida({ importacao }: { importacao: ImportacaoFatura }) {
  const partes = [
    importacao.cartaoDetectado ? descreverCartao(importacao.cartaoDetectado) : '',
    importacao.vencimentoDetectado
      ? `vencimento ${formatDateBR(importacao.vencimentoDetectado)}${importacao.vencimentoInferido ? ' (calculado pelo cartão)' : ''}`
      : '',
    pluralize(importacao.totalItens, 'lançamento', 'lançamentos')
  ].filter(Boolean);
  return (
    <div className="space-y-1.5">
      <p role="status" className="text-sm text-on-surface">
        <span className="font-semibold">{importacao.sessaoReutilizada ? 'Revisão reaberta' : 'Pronto para revisar'}</span> · {partes.join(' · ')}
      </p>
      {importacao.sessaoReutilizada && (
        <p className="text-xs text-on-surface-variant">Este arquivo já tinha sido enviado: a revisão continua de onde parou.</p>
      )}
      {importacao.leituraParcial && importacao.diferencaLeitura != null && (
        <p className="text-xs text-warning">
          Leitura parcial: diferença de {formatCurrencyBRL(Math.abs(importacao.diferencaLeitura))} para o total da fatura.
        </p>
      )}
      {importacao.avisos.map((aviso) => (
        <p key={aviso} className="text-xs text-on-surface-variant">
          {aviso}
        </p>
      ))}
    </div>
  );
}

type Props = {
  item: ItemFilaImportacao;
  onRetomar: (chave: string, dados: RetomarImportacaoFatura) => void;
  /** Cancela no servidor um envio que ainda não terminou. */
  onCancelar: (chave: string) => void;
  onRemover: (chave: string) => void;
  onReenviar: (chave: string) => void;
  onRevisar: (importacao: ImportacaoFatura) => void;
};

/** Um arquivo da fila de importação: progresso por etapa, pedidos de cartão/senha, falha e conclusão. */
export function ImportarFaturaFilaItem({ item, onRetomar, onCancelar, onRemover, onReenviar, onRevisar }: Props) {
  const importacao = item.importacao;
  const statusServidor = item.fase === 'erro' ? 'erroEnvio' : item.fase !== 'acompanhando' || !importacao ? item.fase : importacao.status;
  // Cancelado pelo usuário chega como `falhou` com um código próprio: não é um erro a corrigir.
  const cancelada = statusServidor === 'falhou' && foiCancelada(importacao);
  const status = cancelada ? 'cancelada' : statusServidor;
  const ocupado = !!item.retomando || !!item.cancelando;
  const podeCancelar = !!item.id && (status === 'processando' || status === 'aguardandoCartao' || status === 'aguardandoSenha');
  const falhou = status === 'erroEnvio' || status === 'falhou';
  const emAndamento = status === 'naFila' || status === 'enviando' || status === 'acompanhando' || status === 'processando';
  const mensagemFalha = status === 'falhou' ? importacao?.erro?.mensagem || 'Não foi possível processar este arquivo.' : item.erro;
  const icone = cancelada ? 'cancel' : falhou ? 'error' : status === 'concluida' ? 'check_circle' : status === 'aguardandoSenha' ? 'lock' : status === 'aguardandoCartao' ? 'credit_card' : 'description';

  return (
    <li
      className={`rounded-2xl border p-4 ${falhou ? 'border-error/30 bg-error/5' : 'border-on-surface/8 bg-surface-container-low'}`}
      data-status={status}
    >
      <div className="flex items-start gap-3">
        <span
          aria-hidden="true"
          className={`material-symbols-outlined mt-0.5 shrink-0 text-xl ${falhou ? 'text-error' : status === 'concluida' ? 'text-primary' : 'text-on-surface-variant'}`}
        >
          {icone}
        </span>
        <div className="min-w-0 flex-1 space-y-3">
          <p className="break-all text-sm font-semibold text-on-surface">{item.nomeArquivo}</p>

          {status === 'naFila' && (
            <p role="status" className="text-sm text-on-surface-variant">
              Aguardando o envio do arquivo anterior…
            </p>
          )}
          {status === 'enviando' && (
            <p role="status" className="text-sm text-on-surface-variant">
              Enviando o arquivo…
            </p>
          )}
          {status === 'acompanhando' && (
            <p role="status" className="text-sm text-on-surface-variant">
              Consultando o andamento…
            </p>
          )}
          {status === 'processando' && importacao && <Etapas etapa={importacao.etapa} />}
          {emAndamento && item.erroConsulta && (
            <p role="alert" className="text-xs text-warning">
              {item.erroConsulta} Tentando de novo…
            </p>
          )}

          {status === 'aguardandoCartao' && importacao && (
            <EscolherCartao importacao={importacao} ocupado={ocupado} onEscolher={(cartaoId) => onRetomar(item.chave, { cartaoId })} />
          )}
          {status === 'aguardandoSenha' && importacao && (
            <PedirSenha
              key={item.tentativas}
              importacao={importacao}
              ocupado={ocupado}
              onEnviar={(senha) => onRetomar(item.chave, { senha })}
            />
          )}
          {item.erroAcao && (
            <p role="alert" className="text-sm text-error">
              {item.erroAcao}
            </p>
          )}

          {falhou && (
            <p role="alert" className="text-sm text-error">
              {mensagemFalha}
            </p>
          )}

          {cancelada && (
            <p role="status" className="text-sm text-on-surface-variant">
              Envio cancelado. Nada foi lançado a partir deste arquivo.
            </p>
          )}

          {status === 'concluida' && importacao && <ResumoConcluida importacao={importacao} />}

          <div className="flex flex-wrap gap-2">
            {status === 'concluida' && importacao && (
              <Button size="sm" onClick={() => onRevisar(importacao)}>
                Revisar agora
              </Button>
            )}
            {(falhou || cancelada) && item.arquivo && (
              <Button size="sm" variant="secondary" onClick={() => onReenviar(item.chave)}>
                Enviar de novo
              </Button>
            )}
            {podeCancelar && (
              <Button
                size="sm"
                variant="ghost"
                loading={!!item.cancelando}
                disabled={ocupado}
                onClick={() => onCancelar(item.chave)}
                aria-label={`Cancelar o envio de ${item.nomeArquivo}`}
              >
                Cancelar envio
              </Button>
            )}
            {(falhou || cancelada || status === 'concluida') && (
              <Button size="sm" variant="ghost" onClick={() => onRemover(item.chave)} aria-label={`Tirar ${item.nomeArquivo} da lista`}>
                {status === 'concluida' ? 'Depois' : 'Remover'}
              </Button>
            )}
          </div>
        </div>
      </div>
    </li>
  );
}
