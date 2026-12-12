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
  const [resultado, setResultado] = useState<{ criadas: number; duplicadas: number } | null>(null);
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
      const novos = new Set(resp.itens.filter(i => !i.jaImportado).map(i => i.chaveImportacao));
      setSelecionados(novos);
      setTimeout(() => tableRef.current?.scrollIntoView({ behavior: 'smooth' }), 100);

      // Arquivo já conferido pelo parser (traz o vencimento da fatura) dispensa a categorização por IA.
      const descricoes = resp.itens.filter(i => !i.jaImportado).map(i => i.descricao);
      if (descricoes.length > 0 && !resp.itens.some(i => i.dataVencimentoFatura)) {
        setLoadingCategorizacao(true);
        agenteApi.categorizar(descricoes).then((catResp) => {
          const map: Record<string, ItemCategoria> = {};
          resp.itens.filter(i => !i.jaImportado).forEach((item, idx) => {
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
    const itensSelecionados = preview.filter(i => selecionados.has(i.chaveImportacao));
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
        })),
      });
      setResultado({ criadas: resp.contasCriadas, duplicadas: resp.contasDuplicadas });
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
    setSelecionados(new Set((preview ?? []).filter(i => !i.jaImportado).map(i => i.chaveImportacao)));
  }

  function limparSelecao() {
    setSelecionados(new Set());
  }

  const itensSelecionadosCount = selecionados.size;
  const totalSelecionado =
    preview?.filter(i => selecionados.has(i.chaveImportacao)).reduce((s, i) => s + i.valor, 0) ?? 0;
  const configCompleta = !!cartaoId && !!recebedorPadraoId;

  const columns: TableColumnsType<ImportacaoFaturaItemPreview> = [
    {
      title: '',
      key: 'sel',
      width: 40,
      sorter: false,
      render: (_, row) => (
        <Checkbox
          checked={selecionados.has(row.chaveImportacao)}
          disabled={row.jaImportado}
          onChange={e => {
            const next = new Set(selecionados);
            if (e.target.checked) next.add(row.chaveImportacao);
            else next.delete(row.chaveImportacao);
            setSelecionados(next);
          }}
        />
      ),
    },
    { title: 'Data', dataIndex: 'dataTransacao', width: 90, render: v => formatDateBR(String(v)) },
    { title: 'Descrição', dataIndex: 'descricao', ellipsis: true },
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
        if (row.jaImportado) return null;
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
              size="small"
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
      width: 100,
      sorter: false,
      render: (_, row) =>
        row.jaImportado ? <Tag color="default">Já importado</Tag> : <Tag color="green">Novo</Tag>,
    },
  ];


  return {
    cartaoId, cartaoOptions, handleCartaoChange, handleCartaoSuccess,
    recebedorPadraoId, setRecebedorPadraoId, pessoaOptions, handlePessoaSuccess,
    quickAddCartaoOpen, setQuickAddCartaoOpen, quickAddPessoaOpen, setQuickAddPessoaOpen,
    arquivo, preview, avisoFormato, errorMsg, resultado,
    loadingPreview, loadingCategorizacao, loadingConfirmar,
    itensSelecionadosCount, totalSelecionado, configCompleta,
    columns, tableRef,
    handleUpload, handleConfirmar, selecionarNovos, limparSelecao, resetState,
  };
}
