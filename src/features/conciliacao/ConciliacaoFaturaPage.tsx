import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Checkbox, Input } from 'antd';
import { Button } from '../../components/ui/Button';
import { PageState } from '../../components/states/PageState';
import { conciliacaoFaturaApi, MAX_PDF_FATURA_BYTES, MAX_PDF_FATURA_MB } from '../../services/http/conciliacao-fatura-api';
import { financeiroApi } from '../../services/http/financeiro-api';
import { getApiErrorMessage } from '../../services/http/api-error';
import { contasPagarModuleConfig, contasReceberModuleConfig } from '../financeiro/module-config';
import type { ConciliacaoFatura } from '../../types/conciliacao-fatura';
import { formatCurrencyBRL } from '../../shared/currency';
import { pluralize } from '../../shared/format';
import { ConciliacaoFaturaGrid } from './ConciliacaoFaturaGrid';
import { criarCamposGrade, type AcoesCriacao } from './ConciliacaoFaturaCampos';
import { ConciliacaoFaturaLote } from './ConciliacaoFaturaLote';
import { criarRascunho, montarCriacao, montarReembolso, applySmartFill, aplicarSugestaoIA, type RascunhoLancamento } from './conciliacao-fatura-form';
import { notify } from '../../store/notification-store';
import { QuickAddPessoaModal } from '../cadastros/quick-add/QuickAddPessoaModal';
import { QuickAddContaGerencialModal } from '../cadastros/quick-add/QuickAddContaGerencialModal';

/** Rascunhos salvos em paralelo, poucos por vez, para não enfileirar dezenas de PUTs. */
const LOTE_SALVAR = 5;

export function ConciliacaoFaturaPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const fileInput = useRef<HTMLInputElement>(null);
  const [senha, setSenha] = useState('');
  const [uploading, setUploading] = useState(false);
  const queryClient = useQueryClient();
  const [session, setSession] = useState<ConciliacaoFatura>();
  const [rows, setRows] = useState<Record<string, RascunhoLancamento>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [mostrarReembolsos, setMostrarReembolsos] = useState(false);
  const [modalRecebedor, setModalRecebedor] = useState(false);
  const [modalPagador, setModalPagador] = useState(false);
  const [modalContaGerencial, setModalContaGerencial] = useState(false);
  const [sugerindo, setSugerindo] = useState(false);
  const [dirty, setDirty] = useState(false);
  // Último rascunho salvo (ou carregado) de cada item: só os que mudaram desde então vão para o PUT.
  const salvosRef = useRef(new Map<string, string>());
  useEffect(() => {
    if (!dirty) return;
    const handler = (e: BeforeUnloadEvent) => { e.preventDefault(); };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [dirty]);
  const { data, isLoading, error: loadError } = useQuery({ queryKey: ['conciliacao-fatura-options', id], enabled: !!id, queryFn: async () => {
    const [fatura, revisoes, recebedores, pagadores, formas, despesas, receitas] = await Promise.all([
      financeiroApi.faturas.obterPorId(id!), conciliacaoFaturaApi.listar(id!), contasPagarModuleConfig.loadPessoaOptions(),
      contasPagarModuleConfig.loadResponsavelOptions(), contasPagarModuleConfig.loadFormaPagamentoOptions(),
      contasPagarModuleConfig.loadRateioOptions(), contasReceberModuleConfig.loadRateioOptions()
    ]);
    return { fatura, revisoes, recebedores, pagadores, formas, despesas, receitas };
  } });
  function carregar(review: ConciliacaoFatura) {
    const forma = review.contasSistema[0]?.formaPagamentoId ?? data?.formas.find(f => f.ehCartao)?.value ?? '';
    const drafts = Object.fromEntries(review.itens.map(item => [item.id, criarRascunho(item, data!.fatura.dataVencimento, forma)]));
    salvosRef.current = new Map(Object.entries(drafts).map(([itemId, draft]) => [itemId, JSON.stringify(draft)]));
    setSession(review); setRows(drafts); setMostrarReembolsos(Object.values(drafts).some(r => r.gerarReembolso)); setMessage('');
  }
  async function abrir(sessionId: string) {
    setBusy(true); setError('');
    try { carregar(await conciliacaoFaturaApi.obter(id!, sessionId)); }
    catch (e) { setError(getApiErrorMessage(e)); }
    finally { setBusy(false); }
  }
  async function importar(file: File) {
    // O limite de tamanho é conferido aqui; o de páginas só o servidor consegue verificar.
    if (file.size > MAX_PDF_FATURA_BYTES) { setError(`O PDF passa de ${MAX_PDF_FATURA_MB} MB. Envie um arquivo menor.`); return; }
    setBusy(true); setUploading(true); setError('');
    try {
      carregar(await (senha ? conciliacaoFaturaApi.iniciar(id!, file, senha) : conciliacaoFaturaApi.iniciar(id!, file)));
      setSenha('');
      await queryClient.invalidateQueries({ queryKey: ['conciliacao-fatura-options', id] });
      void queryClient.invalidateQueries({ queryKey: ['faturas'] });
      void queryClient.invalidateQueries({ queryKey: ['faturas', 'detail', id] });
    }
    catch (e) { setError(getApiErrorMessage(e)); }
    finally { setBusy(false); setUploading(false); }
  }
  const update = useCallback((itemId: string, patch: Partial<RascunhoLancamento>) => {
    setRows(current => {
      const updated = { ...current, [itemId]: { ...current[itemId], ...patch } };
      return session ? applySmartFill(updated, itemId, patch, session.itens, data?.despesas as Array<{ value: string; responsavelPadraoId?: string | null }>) : updated;
    });
    setDirty(true); setMessage('Alterações ainda não salvas.');
  }, [session, data?.despesas]);
  async function salvar() {
    if (!session) return;
    setBusy(true); setError('');
    const failures: string[] = [];
    const alterados = session.itens.filter(x => x.status === 'Pendente' && rows[x.id] && JSON.stringify(rows[x.id]) !== salvosRef.current.get(x.id));
    for (let inicio = 0; inicio < alterados.length; inicio += LOTE_SALVAR) {
      const lote = alterados.slice(inicio, inicio + LOTE_SALVAR);
      const resultados = await Promise.allSettled(lote.map(item =>
        conciliacaoFaturaApi.salvarRascunho(id!, session.id, item.id, rows[item.id], item.atualizadoEmUtc ?? '')));
      const salvos = new Map<string, string>();
      resultados.forEach((resultado, index) => {
        const item = lote[index];
        if (resultado.status === 'fulfilled') {
          salvos.set(item.id, resultado.value.atualizadoEmUtc);
          salvosRef.current.set(item.id, JSON.stringify(rows[item.id]));
        } else {
          failures.push(`${item.descricaoOriginal}: ${getApiErrorMessage(resultado.reason)}`);
        }
      });
      if (salvos.size) {
        setSession(current => current && ({ ...current, itens: current.itens.map(x => salvos.has(x.id) ? { ...x, atualizadoEmUtc: salvos.get(x.id)!, rascunho: rows[x.id] } : x) }));
      }
    }
    if (!failures.length) setDirty(false);
    setError(failures.join(' / '));
    setMessage(failures.length ? 'Algumas linhas não foram salvas.' : alterados.length ? 'Rascunho salvo. Nenhuma conta foi criada.' : 'Nenhuma alteração para salvar.');
    setBusy(false);
  }
  async function recarregarSessao() {
    const updated = await conciliacaoFaturaApi.obter(id!, session!.id);
    setSession(updated);
    // Rascunhos não salvos de itens ainda pendentes continuam valendo (UX-W-20).
    setDirty(updated.itens.some(i => i.status === 'Pendente' && rows[i.id] && JSON.stringify(rows[i.id]) !== salvosRef.current.get(i.id)));
    void queryClient.invalidateQueries({ queryKey: ['faturas'] });
    void queryClient.invalidateQueries({ queryKey: ['faturas', 'detail', id] });
    if (updated.itens.every(i => i.status !== 'Pendente')) {
      notify('success', 'Conciliação concluída', 'Todos os itens da fatura foram processados.');
      navigate(`/faturas/${id}`);
    }
  }
  function handlePessoaCriada(newId: string, label: string, role: 'recebedor' | 'pagador') {
    const option = { label, value: newId };
    queryClient.setQueryData(['conciliacao-fatura-options', id], (prev: typeof data) => {
      if (!prev) return prev;
      return role === 'recebedor'
        ? { ...prev, recebedores: [option, ...prev.recebedores] }
        : { ...prev, pagadores: [option, ...prev.pagadores] };
    });
  }
  function handleContaGerencialCriada(newId: string, label: string) {
    queryClient.setQueryData(['conciliacao-fatura-options', id], (prev: typeof data) => {
      if (!prev) return prev;
      return { ...prev, despesas: [{ label, value: newId }, ...prev.despesas] };
    });
  }
  async function sugerirComIA() {
    if (!session || !id) return;
    setSugerindo(true); setError('');
    try {
      const { sugestoes } = await conciliacaoFaturaApi.sugerir(id, session.id);
      setRows(current => {
        const next = { ...current };
        for (const s of sugestoes) {
          if (!next[s.itemId]) continue;
          const item = session.itens.find(i => i.id === s.itemId);
          if (!item || item.status !== 'Pendente') continue;
          next[s.itemId] = aplicarSugestaoIA(next[s.itemId], s, item.valor, item.descricaoOriginal);
        }
        return next;
      });
      const preenchidos = sugestoes.filter(s => s.confianca > 0).length;
      if (preenchidos > 0) setDirty(true);
      setMessage(preenchidos > 0 ? `IA sugeriu campos para ${pluralize(preenchidos, 'item', 'itens')} (só nos campos vazios). Revise e salve o rascunho.` : 'A IA não encontrou sugestões para os itens pendentes.');
    } catch (e) { setError(getApiErrorMessage(e)); }
    finally { setSugerindo(false); }
  }
  const acoes = useMemo<AcoesCriacao>(() => ({
    onAddRecebedor: () => setModalRecebedor(true),
    onAddPagador: () => setModalPagador(true),
    onAddContaGerencial: () => setModalContaGerencial(true),
  }), []);

  if (isLoading) return <PageState state="loading" />;
  if (loadError || !data || !id) return <PageState state="error" title="Não foi possível carregar a fatura" subtitle={getApiErrorMessage(loadError)} />;
  const semVinculo = session?.contasSistema.filter(c => !session.itens.some(i => i.contaPagarVinculadaId === c.id)) ?? [];
  return <div className="space-y-5">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <p className="text-on-surface-variant">{data.fatura.cartaoNome}</p>
      <Button to={`/faturas/${id}`} variant="secondary">Voltar à fatura</Button>
    </div>
    <section aria-label="Anexar fatura" className="rounded-2xl border border-outline-variant/20 bg-surface-container-low p-5 sm:p-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0 space-y-2">
          <h2 className="text-lg font-semibold">Compare o PDF com os lançamentos da fatura</h2>
          <p className="text-sm text-on-surface-variant">Anexe o PDF baixado do banco para revisar os vínculos antes de confirmar os lançamentos.</p>
          <p className="text-xs text-on-surface-variant">PDF de até {MAX_PDF_FATURA_MB} MB e 20 páginas (o número de páginas é conferido no envio). Imagens são lidas por OCR.</p>
          <p className="text-xs text-on-surface-variant">Extratos abertos usam o vencimento desta fatura ({data.fatura.dataVencimento.split('-').reverse().join('/')}). Confira datas, valores e descrições antes de confirmar.</p>
          <div className="max-w-xs space-y-1">
            <label htmlFor="senha-pdf" className="text-sm">Senha do PDF (se houver)</label>
            <Input.Password id="senha-pdf" value={senha} maxLength={128} disabled={busy} autoComplete="off"
              onChange={e => setSenha(e.target.value)} placeholder="Preencha antes de anexar" />
            <p className="text-xs text-on-surface-variant">Usada apenas para abrir o arquivo. Não é salva.</p>
          </div>
          {uploading && <p role="status" className="text-sm text-on-surface-variant">Enviando e reconhecendo os lançamentos. PDFs com imagens podem levar alguns minutos.</p>}
          {session && <p className="break-all text-sm text-primary">Arquivo anexado: {session.nomeArquivo}</p>}
        </div>
        <input ref={fileInput} hidden aria-label="PDF da fatura" type="file" accept=".pdf,application/pdf" disabled={busy}
          onChange={e => { const file = e.target.files?.[0]; if (file) void importar(file); e.target.value = ''; }} />
        <Button type="button" disabled={busy} loading={uploading} className="shrink-0"
          icon={<span aria-hidden="true" className="material-symbols-outlined text-xl">upload_file</span>}
          onClick={() => fileInput.current?.click()}>{uploading ? 'Enviando e lendo PDF...' : 'Anexar PDF da fatura'}</Button>
      </div>
    </section>
    <div className="flex flex-wrap items-center gap-3">
      {!session && data.revisoes.map(r => <Button key={r.id} variant="secondary" disabled={busy} onClick={() => void abrir(r.id)}>Retomar {r.nomeArquivo}</Button>)}
      {session && <><Button variant="secondary" disabled={busy} onClick={() => void salvar()}>Salvar rascunho</Button>
        <Button variant="secondary" disabled={busy || sugerindo} loading={sugerindo} onClick={() => void sugerirComIA()}
          icon={<span aria-hidden="true" className="material-symbols-outlined text-xl">auto_awesome</span>}>
          {sugerindo ? 'Analisando com IA...' : 'Sugerir com IA'}
        </Button>
        <Checkbox checked={mostrarReembolsos} disabled={busy} onChange={e => setMostrarReembolsos(e.target.checked)}>Detalhes avançados de reembolso</Checkbox></>}
    </div>
    {error && <p role="alert" className="text-error">{error}</p>}
    {message && <p role="status" className="text-sm text-on-surface-variant">{message}</p>}
    {session && <>
      {session.avisoLeitura && <p role="status" className="rounded-xl border border-outline-variant/30 bg-surface-container-low p-4 text-sm">{session.avisoLeitura}</p>}
      <div className="flex flex-wrap gap-5 text-sm"><span>Lançamentos do PDF: {formatCurrencyBRL(session.itens.reduce((s, i) => s + i.valor, 0))}</span>
        {session.totalDocumento != null && <span>Total impresso no PDF: {formatCurrencyBRL(session.totalDocumento)}</span>}
        <span>Contas da fatura: {formatCurrencyBRL(session.contasSistema.reduce((s, c) => s + c.valor, 0))}</span>
        <span>Pendentes: {session.itens.filter(i => i.status === 'Pendente').length}</span></div>
      <ConciliacaoFaturaGrid key={session.id} session={session} disabled={busy} onBusyChange={setBusy}
        onEscolha={(itemId, escolha) => update(itemId, escolha)}
        campos={criarCamposGrade(rows, data, update, mostrarReembolsos, { faturaId: id, sessionId: session.id }, acoes)}
        toolbar={(ids, saving) => <ConciliacaoFaturaLote ids={ids} options={data} disabled={saving || busy} onApply={(selected, transform) => {
          const valorPorItem = new Map(session.itens.map(i => [i.id, i.valor]));
          setRows(current => Object.fromEntries(Object.entries(current).map(([key, row]) => [key, selected.includes(key) ? transform(row, valorPorItem.get(key) ?? 0) : row])));
          setDirty(true); setMessage('Alterações ainda não salvas.');
        }} />}
        renderSummary={itemId => {
          const row = rows[itemId];
          if (!row) return null;
          const parts: string[] = [];
          if (row.pagadorId) { const o = data.pagadores.find(p => p.value === row.pagadorId); if (o) parts.push(`Pagador: ${o.label}`); }
          if (row.recebedorId) { const o = data.recebedores.find(r => r.value === row.recebedorId); if (o) parts.push(`Recebedor: ${o.label}`); }
          const cgId = row.rateios[0]?.contaGerencialId;
          if (cgId) { const o = data.despesas.find(d => d.value === cgId); if (o) parts.push(`Conta: ${typeof o.label === 'string' ? o.label : (o as { displayText?: string }).displayText ?? ''}`); }
          return parts.length ? <span className="text-xs text-on-surface-variant">{parts.join(' · ')}</span> : null;
        }}
        onBatchComplete={recarregarSessao}
        onConfirmar={async (itemId, request) => {
          try {
            await conciliacaoFaturaApi.vincular(id, session.id, itemId,
              { ...request, aprender: rows[itemId].aprender, camposParaAprender: rows[itemId].camposParaAprender,
                reembolso: session.contasSistema.find(c => c.id === request.contaPagarId)?.grupoReembolsoId ? null : montarReembolso(rows[itemId]) });
          } catch (e) { throw new Error(getApiErrorMessage(e), { cause: e }); }
        }}
        onCriar={async itemId => {
          try { await conciliacaoFaturaApi.criar(id, session.id, itemId, montarCriacao(session.itens.find(i => i.id === itemId)!, rows[itemId])); }
          catch (e) { throw new Error(getApiErrorMessage(e), { cause: e }); }
        }}
        onIgnorar={async itemId => {
          try { await conciliacaoFaturaApi.ignorar(id, session.id, itemId); }
          catch (e) { throw new Error(getApiErrorMessage(e), { cause: e }); }
        }} />
      <section className="space-y-2 rounded-2xl bg-surface-container-low p-4"><h2 className="font-bold">Ainda sem vínculo no sistema ({semVinculo.length})</h2>
        {semVinculo.map(c => <p key={c.id}><Link className="text-primary" to={`/contas-pagar/${c.id}`}>{c.descricao}</Link> · {formatCurrencyBRL(c.valor)}</p>)}
        {!semVinculo.length && <p className="text-sm text-on-surface-variant">Todos os lançamentos do sistema estão vinculados.</p>}
      </section>
    </>}
    <QuickAddPessoaModal open={modalRecebedor} onClose={() => setModalRecebedor(false)} defaultRole="recebedor"
      onSuccess={(id, label) => handlePessoaCriada(id, label, 'recebedor')} />
    <QuickAddPessoaModal open={modalPagador} onClose={() => setModalPagador(false)} defaultRole="pagador"
      onSuccess={(id, label) => handlePessoaCriada(id, label, 'pagador')} />
    <QuickAddContaGerencialModal open={modalContaGerencial} onClose={() => setModalContaGerencial(false)} defaultTipo="Despesa"
      onSuccess={handleContaGerencialCriada} />
  </div>;
}
