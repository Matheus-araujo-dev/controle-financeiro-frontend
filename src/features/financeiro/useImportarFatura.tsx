import { useEffect, useRef, useState } from 'react';
import { Checkbox, Select, Spin, Tag } from 'antd';
import { RobotOutlined } from '@ant-design/icons';
import type { TableColumnsType } from '../../components/data/AppDataTable';
import { cadastrosApi } from '../../services/http/cadastros-api';
import { financeiroApi } from '../../services/http/financeiro-api';
import type { ImportacaoFaturaItemPreview } from '../../services/http/financeiro-api';
import { agenteApi } from '../../services/http/agente-api';
import type { CartaoResumo, ContaGerencialResumo, PessoaResumo } from '../../types/cadastros';
import { formatCurrencyBRL } from '../../shared/currency';
import { formatDateBR } from '../../shared/date';
import { Tooltip } from '../../components/ui/Tooltip';

interface ItemCategoria {
  contaGerencialId: string | null;
  contaGerencialDescricao: string | null;
  confianca: number;
  fonte: 'ia' | 'usuario';
}

type Opt = { value: string; label: string };

function mergeOpt(list: Opt[], next: Opt): Opt[] {
  return [next, ...list.filter(o => o.value !== next.value)];
}

/** Item que o servidor aceita importar (não repetido e fora de fatura fechada/paga). */
export function itemImportavel(item: ImportacaoFaturaItemPreview) {
  return !item.jaImportado && !item.faturaFechada;
}

/** Selecionado por padrão: importável e sem suspeita de duplicata (essa exige escolha do usuário). */
export function itemSelecionadoPorPadrao(item: ImportacaoFaturaItemPreview) {
  return itemImportavel(item) && !item.possivelDuplicata;
}

export type ResultadoImportacaoFatura = {
  criadas: number;
  duplicadas: number;
  possivelmenteDuplicadas: number;
  emFaturaFechada: number;
};

/** Resumo pós-confirmação: o que entrou e o que o servidor deixou de fora, e por quê. */
export function descreverResultadoImportacao(resultado: ResultadoImportacaoFatura): string[] {
  const linhas = [`${resultado.criadas} lançamento(s) criado(s).`];
  if (resultado.duplicadas > 0) linhas.push(`${resultado.duplicadas} ignorado(s) por já terem sido importados.`);
  if (resultado.possivelmenteDuplicadas > 0) {
    linhas.push(`${resultado.possivelmenteDuplicadas} não importado(s) por possível duplicata (mesma data, valor e parcela de compra já lançada).`);
  }
  if (resultado.emFaturaFechada > 0) {
    linhas.push(`${resultado.emFaturaFechada} não importado(s) por cair em fatura fechada ou paga; reabra a fatura para importá-los.`);
  }
  return linhas;
}

/** Avisos da prévia sobre itens que pedem atenção antes de confirmar. */
export function avisosDaPrevia(itens: ImportacaoFaturaItemPreview[]): string[] {
  const avisos: string[] = [];
  const duplicatas = itens.filter(i => itemImportavel(i) && i.possivelDuplicata).length;
  const fechadas = itens.filter(i => !i.jaImportado && i.faturaFechada).length;
  if (duplicatas > 0) {
    avisos.push(`${duplicatas} item(ns) batem com compras já lançadas no cartão (mesma data, valor e parcela) e ficaram desmarcados. Use "Importar mesmo assim" se forem compras diferentes.`);
  }
  if (fechadas > 0) {
    avisos.push(`${fechadas} item(ns) caem em fatura fechada ou paga e não podem ser importados. Reabra a fatura antes, se for o caso.`);
  }
  return avisos;
}

interface UseImportarFaturaOptions {
  /** Carrega os dados de apoio só enquanto a tela/modal está visível. */
  ativo: boolean;
  initialCartaoId?: string;
  onSuccess?: () => void;
  /** Aviso para ações inválidas (ex.: upload sem cartão); sem ele a ação é só ignorada. */
  onAviso?: (mensagem: string) => void;
}

/**
 * Estado e regras da importação de fatura, compartilhados pela página (`/faturas/importar`) e pelo
 * modal da lista de faturas — antes eram duas cópias que divergiram no payload enviado.
 */
export function useImportarFatura({ ativo, initialCartaoId, onSuccess, onAviso }: UseImportarFaturaOptions) {
  const [cartoes, setCartoes] = useState<CartaoResumo[]>([]);
  const [pessoas, setPessoas] = useState<PessoaResumo[]>([]);
  const [contasGerenciais, setContasGerenciais] = useState<ContaGerencialResumo[]>([]);
  const [extraCartoes, setExtraCartoes] = useState<Opt[]>([]);
  const [extraPessoas, setExtraPessoas] = useState<Opt[]>([]);

  const [cartaoId, setCartaoId] = useState(initialCartaoId ?? '');
  const [recebedorPadraoId, setRecebedorPadraoId] = useState('');

  const [quickAddCartaoOpen, setQuickAddCartaoOpen] = useState(false);
  const [quickAddPessoaOpen, setQuickAddPessoaOpen] = useState(false);

  const [arquivo, setArquivo] = useState<File | null>(null);
  const [preview, setPreview] = useState<ImportacaoFaturaItemPreview[] | null>(null);
  const [avisoFormato, setAvisoFormato] = useState<string | null>(null);
  const [selecionados, setSelecionados] = useState<Set<string>>(new Set());
  const [categorizacoes, setCategorizacoes] = useState<Record<string, ItemCategoria>>({});
  const [loadingCategorizacao, setLoadingCategorizacao] = useState(false);

  const [loadingPreview, setLoadingPreview] = useState(false);
  const [loadingConfirmar, setLoadingConfirmar] = useState(false);
  const [resultado, setResultado] = useState<ResultadoImportacaoFatura | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const tableRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!ativo) return;
    Promise.all([
      cadastrosApi.cartoes.listar({ page: 1, pageSize: 100, ativo: true }),
      cadastrosApi.pessoas.listar({ page: 1, pageSize: 200, ativo: true }),
      cadastrosApi.contasGerenciais.listar({
        page: 1, pageSize: 200, search: '', tipo: 'Despesa', ativo: true, aceitaLancamentos: true
      }),
    ]).then(([c, p, cg]) => {
      setCartoes(c.items ?? []);
      setPessoas(p.items ?? []);
      setContasGerenciais(cg.items ?? []);
    }).catch(() => {
      setErrorMsg('Não foi possível carregar cartões e pessoas. Verifique a conexão e tente novamente.');
    });
  }, [ativo]);

  useEffect(() => {
    if (ativo) setCartaoId(initialCartaoId ?? '');
  }, [ativo, initialCartaoId]);

  const cartaoOptions: Opt[] = [
    ...extraCartoes,
    ...cartoes
      .map(c => ({ value: c.id, label: `${c.nome}${c.numeroFinal ? ` •••• ${c.numeroFinal}` : ''}` }))
      .filter(o => !extraCartoes.some(e => e.value === o.value)),
  ];

  const pessoaOptions: Opt[] = [
    ...extraPessoas,
    ...pessoas
      .map(p => ({ value: p.id, label: p.nome }))
      .filter(o => !extraPessoas.some(e => e.value === o.value)),
  ];

  function handleCartaoSuccess(newId: string, label: string) {
    setExtraCartoes(prev => mergeOpt(prev, { value: newId, label }));
    setCartaoId(newId);
    setQuickAddCartaoOpen(false);
  }

  function handlePessoaSuccess(newId: string, label: string) {
    setExtraPessoas(prev => mergeOpt(prev, { value: newId, label }));
    setRecebedorPadraoId(newId);
    setQuickAddPessoaOpen(false);
  }

  function resetState() {
    setArquivo(null);
    setPreview(null);
    setAvisoFormato(null);
    setSelecionados(new Set());
    setCategorizacoes({});
    setResultado(null);
    setErrorMsg(null);
  }

  /** Trocar de cartão invalida a prévia: as chaves de importação são por cartão. */
  function handleCartaoChange(novoCartaoId: string) {
    setCartaoId(novoCartaoId);
    resetState();
  }

  async function handleUpload(file: File) {
    if (!cartaoId) {
      onAviso?.('Selecione o cartão antes de fazer o upload.');
      return false;
    }
    setArquivo(file);
    setPreview(null);
    setResultado(null);
    setSelecionados(new Set());
    setCategorizacoes({});
    setErrorMsg(null);
    setLoadingPreview(true);

    try {
      const resp = await financeiroApi.faturas.importar.preview(cartaoId, file);
      setPreview(resp.itens);
      setAvisoFormato(resp.avisoFormato);
      const novos = new Set(resp.itens.filter(itemSelecionadoPorPadrao).map(i => i.chaveImportacao));
      setSelecionados(novos);
      setTimeout(() => tableRef.current?.scrollIntoView({ behavior: 'smooth' }), 100);

      // Arquivo já conferido pelo parser (traz o vencimento da fatura) dispensa a categorização por IA.
      const importaveis = resp.itens.filter(itemImportavel);
      const descricoes = importaveis.map(i => i.descricao);
      if (descricoes.length > 0 && !resp.itens.some(i => i.dataVencimentoFatura)) {
        setLoadingCategorizacao(true);
        agenteApi.categorizar(descricoes).then((catResp) => {
          const map: Record<string, ItemCategoria> = {};
          importaveis.forEach((item, idx) => {
            const cat = catResp.itens[idx];
            if (cat?.contaGerencialId) {
              map[item.chaveImportacao] = {
                contaGerencialId: cat.contaGerencialId,
                contaGerencialDescricao: cat.contaGerencialDescricao,
                confianca: cat.confianca,
                fonte: 'ia',
              };
            }
          });
          setCategorizacoes(map);
        }).catch(() => {}).finally(() => setLoadingCategorizacao(false));
      }
    } catch {
      setErrorMsg('Erro ao processar o arquivo. Verifique se é um PDF, CSV ou OFX válido.');
    } finally {
      setLoadingPreview(false);
    }
    return false;
  }

  async function handleConfirmar() {
    if (!cartaoId || !recebedorPadraoId || !preview || loadingConfirmar) return;
    const itensSelecionados = preview.filter(i => itemImportavel(i) && selecionados.has(i.chaveImportacao));
    if (itensSelecionados.length === 0) {
      onAviso?.('Selecione ao menos um item para importar.');
      return;
    }

    setLoadingConfirmar(true);
    setErrorMsg(null);
    try {
      const resp = await financeiroApi.faturas.importar.confirmar({
        cartaoId,
        recebedorPadraoId,
        itens: itensSelecionados.map(i => ({
          dataTransacao: i.dataTransacao,
          descricao: i.descricao,
          valor: i.valor,
          chaveImportacao: i.chaveImportacao,
          dataVencimentoFatura: i.dataVencimentoFatura,
          numeroParcela: i.numeroParcela,
          quantidadeParcelas: i.quantidadeParcelas,
          contaGerencialId: categorizacoes[i.chaveImportacao]?.contaGerencialId ?? undefined,
          // Possível duplicata só chega aqui marcada pelo usuário: confirma a importação mesmo assim.
          ...(i.possivelDuplicata ? { importarMesmoSeDuplicata: true } : {}),
        })),
      });
      setResultado({
        criadas: resp.contasCriadas,
        duplicadas: resp.contasDuplicadas,
        possivelmenteDuplicadas: resp.contasPossivelmenteDuplicadas ?? 0,
        emFaturaFechada: resp.itensEmFaturaFechada ?? 0,
      });
      setPreview(null);
      setArquivo(null);
      setSelecionados(new Set());
      setCategorizacoes({});
      onSuccess?.();
    } catch {
      setErrorMsg('Erro ao confirmar a importação. Tente novamente.');
    } finally {
      setLoadingConfirmar(false);
    }
  }

  function selecionarNovos() {
    setSelecionados(new Set((preview ?? []).filter(itemSelecionadoPorPadrao).map(i => i.chaveImportacao)));
  }

  function alternarSelecao(chave: string, marcado: boolean) {
    setSelecionados(prev => {
      const next = new Set(prev);
      if (marcado) next.add(chave);
      else next.delete(chave);
      return next;
    });
  }

  function limparSelecao() {
    setSelecionados(new Set());
  }

  const itensSelecionadosCount = selecionados.size;
  const totalSelecionado =
    preview?.filter(i => selecionados.has(i.chaveImportacao)).reduce((s, i) => s + i.valor, 0) ?? 0;
  const avisosPreview = preview ? avisosDaPrevia(preview) : [];
  const configCompleta = !!cartaoId && !!recebedorPadraoId;

  const columns: TableColumnsType<ImportacaoFaturaItemPreview> = [
    {
      title: '',
      key: 'sel',
      width: 40,
      sorter: false,
      render: (_, row) => (
        <Checkbox
          className="tap-44"
          aria-label={`Importar ${row.descricao}`}
          checked={selecionados.has(row.chaveImportacao)}
          disabled={!itemImportavel(row)}
          onChange={e => alternarSelecao(row.chaveImportacao, e.target.checked)}
        />
      ),
    },
    { title: 'Data', dataIndex: 'dataTransacao', width: 90, render: v => formatDateBR(String(v)) },
    { title: 'Descrição', dataIndex: 'descricao' },
    ...(preview?.some(i => i.dataVencimentoFatura) ? [{ title: 'Vencimento da fatura', dataIndex: 'dataVencimentoFatura', width: 135, render: (v: unknown) => v ? formatDateBR(String(v)) : '—' }] : []),
    { title: 'Valor', dataIndex: 'valor', width: 110, align: 'right', render: v => formatCurrencyBRL(Number(v)) },
    {
      title: (
        <span className="flex items-center gap-1">
          Categoria
          {loadingCategorizacao ? <Spin size="small" /> : <RobotOutlined style={{ opacity: 0.4 }} />}
        </span>
      ),
      key: 'categoria',
      width: 190,
      sorter: false,
      render: (_, row) => {
        if (!itemImportavel(row)) return null;
        const cat = categorizacoes[row.chaveImportacao];
        return (
          <div className="flex flex-col gap-1">
            {cat && (
              <Tooltip content={`IA — confiança ${Math.round(cat.confianca * 100)}%`}>
                <Tag
                  color={cat.confianca >= 0.8 ? 'green' : 'orange'}
                  icon={<RobotOutlined />}
                  style={{ cursor: 'default', fontSize: 11 }}
                >
                  {cat.contaGerencialDescricao}
                </Tag>
              </Tooltip>
            )}
            <Select
              aria-label={`Categoria de ${row.descricao}`}
              variant="borderless"
              placeholder="Sobrescrever..."
              value={cat?.fonte === 'usuario' ? cat.contaGerencialId : undefined}
              style={{ width: '100%' }}
              showSearch
              allowClear
              filterOption={(input, opt) => (opt?.label ?? '').toLowerCase().includes(input.toLowerCase())}
              options={contasGerenciais.map(c => ({ value: c.id, label: c.descricao }))}
              onChange={(val, opt) => {
                const next = { ...categorizacoes };
                if (val) {
                  const label = Array.isArray(opt) ? opt[0]?.label : (opt as { label: string })?.label;
                  next[row.chaveImportacao] = {
                    contaGerencialId: val,
                    contaGerencialDescricao: label ?? val,
                    confianca: 1,
                    fonte: 'usuario',
                  };
                } else {
                  delete next[row.chaveImportacao];
                }
                setCategorizacoes(next);
              }}
            />
          </div>
        );
      },
    },
    {
      title: 'Status',
      key: 'status',
      width: 150,
      sorter: false,
      render: (_, row) => {
        if (row.jaImportado) return <Tag color="default">Já importado</Tag>;
        if (row.faturaFechada) {
          return (
            <Tooltip content="A fatura desta compra está fechada ou paga. Reabra a fatura para importar.">
              <Tag color="red">Fatura fechada</Tag>
            </Tooltip>
          );
        }
        if (row.possivelDuplicata) {
          return (
            <div className="flex flex-col items-start gap-1">
              <Tooltip content="Já existe compra neste cartão com a mesma data, valor e parcela.">
                <Tag color="orange">Possível duplicata</Tag>
              </Tooltip>
              <Checkbox
                className="min-h-11"
                checked={selecionados.has(row.chaveImportacao)}
                onChange={e => alternarSelecao(row.chaveImportacao, e.target.checked)}
              >
                <span className="text-xs">Importar mesmo assim</span>
              </Checkbox>
            </div>
          );
        }
        return <Tag color="green">Novo</Tag>;
      },
    },
  ];


  return {
    cartaoId, cartaoOptions, handleCartaoChange, handleCartaoSuccess,
    recebedorPadraoId, setRecebedorPadraoId, pessoaOptions, handlePessoaSuccess,
    quickAddCartaoOpen, setQuickAddCartaoOpen, quickAddPessoaOpen, setQuickAddPessoaOpen,
    arquivo, preview, avisoFormato, avisosPreview, errorMsg, resultado,
    loadingPreview, loadingCategorizacao, loadingConfirmar,
    itensSelecionadosCount, totalSelecionado, configCompleta,
    columns, tableRef,
    handleUpload, handleConfirmar, selecionarNovos, limparSelecao, resetState,
  };
}
