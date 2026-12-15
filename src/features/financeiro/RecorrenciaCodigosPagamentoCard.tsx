import { useEffect, useMemo, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Button } from '../../components/ui/Button';
import { ConfirmDialog } from '../../components/feedback/ConfirmDialog';
import { AvisosExtracao, CodigoCandidatoTexto } from '../../components/pagamento/CandidatosCodigoLista';
import { CopiarCodigoButton } from '../../components/pagamento/CopiarCodigoButton';
import { useExtrairCodigos } from '../../components/pagamento/useExtrairCodigos';
import { codigosPagamentoApi, type CodigoPagamentoCompetencia } from '../../services/http/codigos-pagamento-api';
import { getApiErrorMessage } from '../../services/http/api-error';
import { analisarCodigoPagamento, descreverTipoCodigo } from '../../shared/codigo-pagamento';
import { competenciaValida, sugerirCompetencia } from '../../shared/codigo-pagamento-match';
import { formatCurrencyBRL } from '../../shared/currency';
import { formatDateBR } from '../../shared/date';
import { notify } from '../../store/notification-store';

type Linha = { competencia: string; original: string; codigo: string; item?: CodigoPagamentoCompetencia };
type Importacao = { codigo: string; competencia: string; usar: boolean };

const fieldClass = 'h-9 w-full rounded-xl border border-on-surface/12 bg-surface-container-lowest px-3 text-xs';

function rotuloCompetencia(competencia: string): string {
  const [ano, mes] = competencia.split('-');
  return mes && ano ? `${mes}/${ano}` : competencia;
}

/**
 * Códigos de pagamento por competência de uma recorrência de despesa: edição em tabela,
 * importação de PDF/imagem com sugestão de competência e confirmação antes de salvar.
 */
export function RecorrenciaCodigosPagamentoCard({ recorrenciaId }: { recorrenciaId: string }) {
  const queryClient = useQueryClient();
  const arquivoRef = useRef<HTMLInputElement>(null);
  const extracao = useExtrairCodigos();
  const { data, isLoading, error } = useQuery({
    queryKey: ['recorrencias', 'codigos-pagamento', recorrenciaId],
    queryFn: () => codigosPagamentoApi.obterDaRecorrencia(recorrenciaId),
    staleTime: 30_000,
    retry: false
  });

  const [linhas, setLinhas] = useState<Linha[]>([]);
  const [novaCompetencia, setNovaCompetencia] = useState('');
  const [salvando, setSalvando] = useState(false);
  const [erroSalvar, setErroSalvar] = useState<string | null>(null);
  const [dialogo, setDialogo] = useState(false);
  const [importacao, setImportacao] = useState<Importacao[]>([]);

  useEffect(() => {
    if (!data) return;
    setLinhas(data.itens.map((item) => ({
      competencia: item.competencia ?? '',
      original: item.codigo ?? '',
      codigo: item.codigo ?? '',
      item
    })));
  }, [data]);

  const alteradas = useMemo(() => linhas.filter((linha) => linha.codigo.trim() !== linha.original), [linhas]);
  const invalidas = alteradas.filter((linha) => linha.codigo.trim() && !analisarCodigoPagamento(linha.codigo).ok);

  const alterar = (competencia: string, codigo: string) =>
    setLinhas((atuais) => atuais.map((linha) => (linha.competencia === competencia ? { ...linha, codigo } : linha)));

  const garantirCompetencia = (atuais: Linha[], competencia: string): Linha[] =>
    atuais.some((linha) => linha.competencia === competencia)
      ? atuais
      : [...atuais, { competencia, original: '', codigo: '' }].sort((a, b) => a.competencia.localeCompare(b.competencia));

  const adicionarCompetencia = () => {
    if (!competenciaValida(novaCompetencia)) {
      notify('error', 'Competência inválida', 'Informe o mês no formato AAAA-MM.');
      return;
    }
    setLinhas((atuais) => garantirCompetencia(atuais, novaCompetencia));
    setNovaCompetencia('');
  };

  const abrirArquivo = async (arquivo: File | undefined) => {
    if (!arquivo) return;
    setDialogo(true);
    const lido = await extracao.ler(arquivo);
    const itens = data?.itens ?? [];
    setImportacao((lido?.candidatos ?? []).map((candidato) => {
      const competencia = sugerirCompetencia(candidato, itens) ?? '';
      return { codigo: candidato.codigo ?? '', competencia, usar: Boolean(competencia) };
    }));
  };

  const confirmarImportacao = () => {
    const escolhidas = importacao.filter((item) => item.usar && item.codigo);
    const semCompetencia = escolhidas.find((item) => !competenciaValida(item.competencia));
    if (semCompetencia) {
      notify('error', 'Competência inválida', 'Escolha o mês (AAAA-MM) de cada código marcado.');
      return;
    }
    setLinhas((atuais) => escolhidas.reduce((acc, item) => {
      const comLinha = garantirCompetencia(acc, item.competencia);
      return comLinha.map((linha) => (linha.competencia === item.competencia ? { ...linha, codigo: item.codigo } : linha));
    }, atuais));
    setDialogo(false);
    extracao.limpar();
    if (escolhidas.length > 0) notify('info', 'Códigos importados', 'Confira a tabela e clique em "Salvar códigos".');
  };

  const salvar = async () => {
    if (invalidas.length > 0) {
      setErroSalvar(`Código inválido em ${invalidas.map((linha) => rotuloCompetencia(linha.competencia)).join(', ')}.`);
      return;
    }
    setSalvando(true);
    setErroSalvar(null);
    try {
      const resultado = await codigosPagamentoApi.salvarNaRecorrencia(
        recorrenciaId,
        alteradas.map((linha) => ({ competencia: linha.competencia, codigo: linha.codigo.trim() }))
      );
      queryClient.setQueryData(['recorrencias', 'codigos-pagamento', recorrenciaId], resultado);
      await queryClient.invalidateQueries({ queryKey: ['contas-pagar'] });
      notify(
        'success',
        'Códigos salvos',
        resultado.ocorrenciasAtualizadas > 0
          ? `${resultado.ocorrenciasAtualizadas} conta(s) em aberto atualizada(s).`
          : 'As próximas ocorrências serão geradas com o código.'
      );
    } catch (erro) {
      const mensagem = getApiErrorMessage(erro);
      setErroSalvar(mensagem);
      notify('error', 'Falha ao salvar os códigos', mensagem);
    } finally {
      setSalvando(false);
    }
  };

  return (
    <section aria-label="Códigos de pagamento por competência" className="space-y-4 rounded-3xl border border-outline-variant/10 bg-surface-container-low p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-headline text-base font-bold text-on-surface">Códigos de pagamento por competência</h2>
          <p className="text-xs text-on-surface-variant">Pix ou boleto de cada mês. Salvar atualiza as contas em aberto; as futuras já nascem com o código.</p>
        </div>
        <div className="flex gap-2">
          <Button variant="secondary" onClick={() => arquivoRef.current?.click()}>
            Importar PDF/imagem
          </Button>
          <Button variant="primary" loading={salvando} disabled={alteradas.length === 0} onClick={() => void salvar()}>
            Salvar códigos
          </Button>
        </div>
        <input
          ref={arquivoRef}
          type="file"
          accept="application/pdf,image/*"
          className="hidden"
          data-testid="recorrencia-codigos-arquivo"
          onChange={(event) => {
            void abrirArquivo(event.target.files?.[0]);
            event.target.value = '';
          }}
        />
      </div>

      {error ? <p role="alert" className="text-xs font-semibold text-error">{getApiErrorMessage(error)}</p> : null}
      {erroSalvar ? <p role="alert" className="text-xs font-semibold text-error">{erroSalvar}</p> : null}
      {isLoading ? <p className="text-xs text-on-surface-variant">Carregando códigos...</p> : null}

      {linhas.length > 0 ? (
        <ul className="divide-y divide-on-surface/5" aria-label="Competências">
          {linhas.map((linha) => {
            const analise = linha.codigo.trim() ? analisarCodigoPagamento(linha.codigo, linha.item?.dataVencimento ?? undefined) : null;
            return (
              <li key={linha.competencia} className="grid grid-cols-1 gap-2 py-3 text-xs sm:grid-cols-[90px_110px_110px_minmax(0,1fr)_auto] sm:items-start">
                <span className="font-semibold text-on-surface">{rotuloCompetencia(linha.competencia)}</span>
                <span className="text-on-surface-variant">
                  {linha.item?.dataVencimento ? `Vence ${formatDateBR(linha.item.dataVencimento)}` : 'Sem conta gerada'}
                </span>
                <span className="text-on-surface-variant">{linha.item?.valor != null ? formatCurrencyBRL(linha.item.valor) : '—'}</span>
                <div className="min-w-0">
                  <input
                    aria-label={`Código de pagamento de ${rotuloCompetencia(linha.competencia)}`}
                    value={linha.codigo}
                    onChange={(event) => alterar(linha.competencia, event.target.value)}
                    placeholder="Cole o Pix ou a linha digitável"
                    className={`${fieldClass} font-mono`}
                    spellCheck={false}
                    autoComplete="off"
                  />
                  {analise ? (
                    <span className={`mt-1 block text-[11px] ${analise.ok ? 'text-on-surface-variant' : 'font-semibold text-error'}`}>
                      {analise.ok ? descreverTipoCodigo(analise.valor.tipo) : analise.erro}
                    </span>
                  ) : null}
                </div>
                <div>{analise?.ok ? <CopiarCodigoButton codigo={analise.valor.codigo} compact /> : null}</div>
              </li>
            );
          })}
        </ul>
      ) : !isLoading ? (
        <p className="text-xs text-on-surface-variant">Nenhuma competência com conta ou código ainda.</p>
      ) : null}

      <div className="flex flex-wrap items-end gap-2">
        <label className="space-y-1 text-xs">
          <span className="block font-semibold text-on-surface-variant">Adicionar competência</span>
          <input type="month" aria-label="Nova competência" value={novaCompetencia} onChange={(event) => setNovaCompetencia(event.target.value)} className={fieldClass} />
        </label>
        <Button variant="secondary" onClick={adicionarCompetencia}>
          Adicionar
        </Button>
      </div>

      <ConfirmDialog
        open={dialogo}
        eyebrow="Importar códigos"
        icon="qr_code_scanner"
        title="Códigos encontrados no arquivo"
        body={extracao.carregando ? 'Lendo o arquivo...' : importacao.length > 0 ? 'Confira a competência sugerida para cada código.' : null}
        confirmLabel="Aplicar na tabela"
        confirmDisabled={extracao.carregando || !importacao.some((item) => item.usar)}
        loading={extracao.carregando}
        onClose={() => {
          setDialogo(false);
          extracao.limpar();
        }}
        onConfirm={confirmarImportacao}
      >
        <div className="space-y-3">
          <AvisosExtracao avisos={extracao.resultado?.avisos ?? []} erro={extracao.erro} />
          {!extracao.carregando && !extracao.erro && extracao.resultado && importacao.length === 0 ? (
            <p role="alert" className="text-xs font-semibold text-error">Nenhum código de pagamento encontrado no arquivo.</p>
          ) : null}
          <ul className="space-y-2">
            {(extracao.resultado?.candidatos ?? []).map((candidato, indice) => (
              <li key={`${candidato.codigo}-${indice}`} className="flex flex-col gap-2 rounded-xl border border-on-surface/10 p-3">
                <label className="flex items-start gap-2">
                  <input
                    type="checkbox"
                    checked={importacao[indice]?.usar ?? false}
                    onChange={(event) => setImportacao((atuais) => atuais.map((item, i) => (i === indice ? { ...item, usar: event.target.checked } : item)))}
                  />
                  <CodigoCandidatoTexto candidato={candidato} />
                </label>
                <input
                  type="month"
                  aria-label={`Competência do código ${indice + 1}`}
                  value={importacao[indice]?.competencia ?? ''}
                  onChange={(event) => setImportacao((atuais) => atuais.map((item, i) => (i === indice ? { ...item, competencia: event.target.value } : item)))}
                  className={fieldClass}
                />
              </li>
            ))}
          </ul>
        </div>
      </ConfirmDialog>
    </section>
  );
}
