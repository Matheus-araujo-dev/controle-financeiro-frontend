import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { ManualMcpPage } from './ManualMcpPage';
import { achatarCampos, filtrarIndice } from './manual-mcp-helpers';
import type { GrupoIndiceManual, IndiceManual, ManualFerramenta } from '../../types/manual-mcp';

const manualMcpApiMock = vi.hoisted(() => ({ indice: vi.fn(), ferramenta: vi.fn() }));
vi.mock('../../services/http/manual-mcp-api', () => ({ manualMcpApi: manualMcpApiMock }));

const grupos: GrupoIndiceManual[] = [
  {
    chave: 'lancamentos',
    titulo: 'Lançamentos',
    ferramentas: [
      { ferramenta: 'criar_lancamento', resumo: 'Cria uma despesa.', somenteLeitura: false, aceitaLote: true },
      { ferramenta: 'liquidar', resumo: 'Marca como paga.', somenteLeitura: false, aceitaLote: true }
    ]
  },
  {
    chave: 'consulta',
    titulo: 'Consulta',
    ferramentas: [{ ferramenta: 'listar_contas', resumo: 'Lista contas a pagar.', somenteLeitura: true, aceitaLote: false }]
  }
];

const indice: IndiceManual = {
  instrucoes: 'Use consultar_manual.',
  visaoGeral: [{ chave: 'confirmacao', titulo: 'Confirmação' }],
  grupos
};

const visaoGeral: ManualFerramenta = {
  ferramenta: 'visao_geral',
  grupo: 'inicio',
  grupoTitulo: 'Início',
  resumo: 'Regras comuns.',
  somenteLeitura: true,
  aceitaLote: false,
  secoes: [{ chave: 'confirmacao', titulo: 'Confirmação', markdown: 'Toda escrita pede **código**.' }],
  campos: [],
  receitas: []
};

const criarLancamento: ManualFerramenta = {
  ferramenta: 'criar_lancamento',
  grupo: 'lancamentos',
  grupoTitulo: 'Lançamentos',
  resumo: 'Cria uma despesa.',
  somenteLeitura: false,
  aceitaLote: true,
  secoes: [
    { chave: 'quando_usar', titulo: 'Quando usar', markdown: 'Para registrar uma compra.' },
    { chave: 'campos', titulo: 'Campos', markdown: '| Campo |\n|---|\n| descricao |' }
  ],
  campos: [
    { nome: 'descricao', tipo: 'string', obrigatorio: true, valores: null, descricao: 'Texto da conta.', padrao: null, itens: null },
    { nome: 'modoDivisao', tipo: 'string', obrigatorio: false, valores: ['unica', 'cada'], descricao: 'Sem padrão.', padrao: null, itens: null }
  ],
  receitas: [{ titulo: 'Compra simples', ferramenta: 'criar_lancamento', json: '{"descricao":"Mercado"}' }]
};

function renderPage(rota = '/seguranca/manual-mcp') {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[rota]}>
        <ManualMcpPage />
      </MemoryRouter>
    </QueryClientProvider>
  );
}

describe('ManualMcpPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    manualMcpApiMock.indice.mockResolvedValue(indice);
    manualMcpApiMock.ferramenta.mockImplementation(async (nome: string) => (nome === 'visao_geral' ? visaoGeral : criarLancamento));
  });

  it('abre na visão geral com o índice agrupado', async () => {
    renderPage();
    expect(await screen.findByText('Toda escrita pede', { exact: false })).toBeInTheDocument();
    expect(screen.getByText('Lançamentos')).toBeInTheDocument();
    expect(screen.getByText('listar_contas')).toBeInTheDocument();
    expect(manualMcpApiMock.ferramenta).toHaveBeenCalledWith('visao_geral');
  });

  it('busca no índice e abre a página da ferramenta com campos e receitas copiáveis', async () => {
    const user = userEvent.setup();
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    renderPage();
    await screen.findByText('listar_contas');

    await user.type(screen.getByRole('searchbox', { name: 'Buscar ferramenta' }), 'criar');
    expect(screen.queryByText('listar_contas')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /criar_lancamento/ }));
    expect(await screen.findByText('Para registrar uma compra.')).toBeInTheDocument();
    expect(manualMcpApiMock.ferramenta).toHaveBeenCalledWith('criar_lancamento');
    expect(screen.getAllByText('unica | cada').length).toBeGreaterThan(0);

    await user.click(screen.getByRole('button', { name: 'Copiar JSON: Compra simples' }));
    await waitFor(() => expect(writeText).toHaveBeenCalledWith('{"descricao":"Mercado"}'));
  });

  it('mostra erro quando o índice falha', async () => {
    manualMcpApiMock.indice.mockRejectedValue(new Error('falhou'));
    renderPage();
    expect(await screen.findByText('Não foi possível carregar o manual')).toBeInTheDocument();
  });
});

describe('helpers do manual', () => {
  it('filtra sem acento e por grupo', () => {
    expect(filtrarIndice(grupos, 'lancamentos')[0].ferramentas).toHaveLength(2);
    expect(filtrarIndice(grupos, 'como paga').map((g) => g.ferramentas.map((f) => f.ferramenta))).toEqual([['liquidar']]);
    expect(filtrarIndice(grupos, 'nada')).toEqual([]);
  });

  it('achata os campos dos itens do lote', () => {
    const linhas = achatarCampos([
      { nome: 'itens', tipo: 'array', obrigatorio: false, valores: null, descricao: null, padrao: null, itens: [
        { nome: 'id', tipo: 'string', obrigatorio: true, valores: null, descricao: null, padrao: null, itens: null }
      ] }
    ]);
    expect(linhas.map((l) => l.caminho)).toEqual(['itens', 'itens[].id']);
  });
});
