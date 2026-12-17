import React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { financeiroApi } from '../../services/http/financeiro-api';
import { notify } from '../../store/notification-store';
import { RecurrenceListPage } from './RecurrenceListPage';
import { selectDateInDateInput } from '../../test/date-input';

vi.mock('../../store/notification-store', () => ({ notify: vi.fn() }));

vi.mock('../../shared/export/workbook', async () => {
  const actual = await vi.importActual<typeof import('../../shared/export/workbook')>('../../shared/export/workbook');
  return { ...actual, createXlsxBlob: vi.fn().mockReturnValue(new Blob(['xlsx'])), createCsvBlob: vi.fn().mockReturnValue(new Blob(['csv'])), downloadBlob: vi.fn() };
});

vi.mock('../../services/http/financeiro-api', () => ({
  financeiroApi: {
    recorrencias: {
      listar: vi.fn(),
      pausar: vi.fn(),
      retomar: vi.fn()
    }
  }
}));

const recorrenciaPagar = {
  id: 'rec-1',
  tipoPeriodicidade: 'Mensal',
  tipoDia: 'DiaFixo',
  diaOrdemMensal: 8,
  dataInicio: '2026-06-08',
  dataFim: '2026-12-08',
  ativa: true,
  permiteEdicaoOcorrenciaIndividual: true,
  observacao: 'Aluguel principal',
  contaOrigemTipo: 'ContaPagar',
  contaOrigemId: 'cp-1',
  descricao: 'Aluguel da sede',
  valorLiquido: 450,
  pessoaNome: 'Fornecedor Fase 3',
  pagadorNome: 'Pagador Fase 3'
};

const recorrenciaReceber = {
  id: 'rec-2',
  tipoPeriodicidade: 'Mensal',
  tipoDia: 'DiaUtil',
  diaOrdemMensal: 5,
  dataInicio: '2026-06-05',
  dataFim: null,
  ativa: true,
  permiteEdicaoOcorrenciaIndividual: false,
  observacao: null,
  contaOrigemTipo: 'ContaReceber',
  contaOrigemId: 'cr-1',
  descricao: 'Contrato de consultoria',
  valorLiquido: 1200,
  pessoaNome: 'Cliente Fase 3',
  pagadorNome: 'Matheus'
};

function mockListar(items: Array<Record<string, unknown> & { valorLiquido: number }>) {
  vi.mocked(financeiroApi.recorrencias.listar).mockResolvedValue({
    items,
    page: 1,
    pageSize: 20,
    totalItems: items.length,
    totalPages: 1,
    summary: {
      totalRegistros: items.length,
      valorTotal: items.reduce((sum, item) => sum + item.valorLiquido, 0)
    }
  } as never);
}

function createTestQueryClient() {
  return new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 }, mutations: { retry: false } } });
}

function renderPage() {
  const queryClient = createTestQueryClient();
  const Wrapper = ({ children }: { children: React.ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
  return render(
    <MemoryRouter>
      <RecurrenceListPage />
    </MemoryRouter>,
    { wrapper: Wrapper }
  );
}

describe('RecurrenceListPage — modelo atualizado e responsável', () => {
  beforeEach(() => vi.clearAllMocks());

  it('ao voltar para a tela rebusca o modelo atualizado (sem mostrar o valor antigo do cache)', async () => {
    const queryClient = createTestQueryClient();
    queryClient.setDefaultOptions({ queries: { retry: false, gcTime: 60_000, staleTime: 5 * 60_000 } });
    const montar = () =>
      render(
        <QueryClientProvider client={queryClient}>
          <MemoryRouter>
            <RecurrenceListPage />
          </MemoryRouter>
        </QueryClientProvider>
      );

    mockListar([{ ...recorrenciaPagar, descricao: 'Financiamento do carro', valorLiquido: 860 }]);
    const primeira = montar();
    expect((await screen.findAllByText('R$860,00')).length).toBeGreaterThan(0);
    primeira.unmount();

    // "Esta e as futuras" atualizou o modelo no backend (pela tela ou pelo MCP).
    mockListar([{ ...recorrenciaPagar, descricao: 'Financiamento do carro', valorLiquido: 869.22 }]);
    montar();
    await waitFor(() => expect(screen.getAllByText('R$869,22').length).toBeGreaterThan(0));
    expect(screen.queryByText('R$860,00')).not.toBeInTheDocument();
  });

  it('acusa recorrência sem membro responsável', async () => {
    mockListar([{ ...recorrenciaPagar, semResponsavel: true }]);
    renderPage();
    expect((await screen.findAllByText('Sem responsável')).length).toBeGreaterThan(0);
  });
});

describe('RecurrenceListPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(financeiroApi.recorrencias.pausar).mockResolvedValue({} as never);
    vi.mocked(financeiroApi.recorrencias.retomar).mockResolvedValue({} as never);
  });

  it('renders recurrence summary split between revenue and expense', async () => {
    mockListar([recorrenciaPagar, recorrenciaReceber]);

    renderPage();

    expect(await screen.findByText('Aluguel da sede')).toBeInTheDocument();
    expect(screen.getByText('Contrato de consultoria')).toBeInTheDocument();
    expect(screen.getByText('Receitas mensais')).toBeInTheDocument();
    expect(screen.getByText('Despesas mensais')).toBeInTheDocument();
    expect(screen.getAllByText('R$1.200,00').length).toBeGreaterThan(0);
    expect(screen.getAllByText('R$450,00').length).toBeGreaterThan(0);
  });

  it('agrupa em Receitas e Despesas e pede ordenação por valor decrescente por padrão', async () => {
    mockListar([recorrenciaPagar, recorrenciaReceber]);

    renderPage();

    const receitas = await screen.findByText('Receitas');
    const despesas = screen.getByText('Despesas');
    // Receitas vêm antes de Despesas, mesmo que a API devolva a despesa primeiro.
    expect(receitas.compareDocumentPosition(despesas) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(financeiroApi.recorrencias.listar).toHaveBeenCalledWith(
      expect.objectContaining({ sortBy: 'valorLiquido', sortDirection: 'Desc' })
    );
  });

  it('valor mensal ignora pausadas e soma todas as páginas do filtro (BUG-20)', async () => {
    const pausada = { ...recorrenciaReceber, id: 'rec-3', ativa: false, valorLiquido: 999 };
    const outraReceita = { ...recorrenciaReceber, id: 'rec-4', valorLiquido: 300 };
    vi.mocked(financeiroApi.recorrencias.listar).mockImplementation(async (filters) => {
      if (filters.pageSize === 200) {
        return { items: [recorrenciaPagar, pausada, outraReceita], page: 1, pageSize: 200, totalItems: 3, totalPages: 1 } as never;
      }
      return { items: [recorrenciaPagar, pausada], page: 1, pageSize: 2, totalItems: 3, totalPages: 2, summary: { totalRegistros: 3, valorTotal: 1749 } } as never;
    });

    renderPage();

    expect(await screen.findByText('Aluguel da sede')).toBeInTheDocument();
    const receitas = screen.getByText('Receitas mensais').closest('article')!;
    await waitFor(() => expect(receitas).toHaveTextContent('R$300,00'));
    expect(receitas).not.toHaveTextContent('Nesta página');
    expect(screen.getByText('Pausadas').closest('article')).toHaveTextContent('1');
  });

  it('avisa que os cards valem só para a página quando não consegue buscar as demais (BUG-20)', async () => {
    vi.mocked(financeiroApi.recorrencias.listar).mockImplementation(async (filters) => {
      if (filters.pageSize === 200) throw new Error('falhou');
      return { items: [recorrenciaPagar, { ...recorrenciaReceber, ativa: false, valorLiquido: 999 }], page: 1, pageSize: 2, totalItems: 30, totalPages: 15, summary: { totalRegistros: 30, valorTotal: 5000 } } as never;
    });

    renderPage();

    expect(await screen.findByText('Aluguel da sede')).toBeInTheDocument();
    const receitas = screen.getByText('Receitas mensais').closest('article')!;
    expect(receitas).toHaveTextContent('R$0,00');
    expect(receitas).toHaveTextContent('Nesta página: 2 de 30');
  });

  it('filters recurring items by search', async () => {
    mockListar([recorrenciaPagar, recorrenciaReceber]);

    renderPage();

    await screen.findByText('Aluguel da sede');

    await userEvent.type(screen.getByLabelText('Busca de recorrências'), 'consultoria');

    await waitFor(() =>
      expect(financeiroApi.recorrencias.listar).toHaveBeenLastCalledWith(
        expect.objectContaining({
          search: 'consultoria',
          page: 1
        })
      )
    );
  });

  it('requests server-side sorting when clicking on the description header', async () => {
    mockListar([recorrenciaReceber, recorrenciaPagar]);

    renderPage();

    await screen.findByText('Contrato de consultoria');

    await userEvent.click(screen.getByRole('columnheader', { name: /descrição/i }));

    await waitFor(() =>
      expect(financeiroApi.recorrencias.listar).toHaveBeenLastCalledWith(
        expect.objectContaining({
          sortBy: 'descricao',
          sortDirection: 'Asc'
        })
      )
    );
  });

  it('renders the status badge without a separate detail action', async () => {
    mockListar([recorrenciaReceber]);

    renderPage();

    await screen.findByText('Contrato de consultoria');

    expect(screen.getByText('Ativa')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Detalhar' })).not.toBeInTheDocument();
  });

  it('pauses an active recurrence and notifies success', async () => {
    mockListar([recorrenciaPagar]);
    vi.mocked(financeiroApi.recorrencias.listar).mockResolvedValue({
      items: [],
      page: 1,
      pageSize: 20,
      totalItems: 0,
      totalPages: 0,
      summary: { totalRegistros: 0, valorTotal: 0 }
    } as never);

    mockListar([recorrenciaPagar]);

    renderPage();

    await screen.findByText('Aluguel da sede');

    await userEvent.click(screen.getByRole('button', { name: /Pausar/i }));

    await waitFor(() => expect(financeiroApi.recorrencias.pausar).toHaveBeenCalledWith('rec-1'));
    expect(notify).toHaveBeenCalledWith('success', 'Recorrência pausada.');
  }, 15000);

  it('resumes a paused recurrence and notifies success', async () => {
    const recorrenciaPausada = { ...recorrenciaPagar, ativa: false };
    mockListar([recorrenciaPausada]);

    renderPage();

    await screen.findByText('Aluguel da sede');

    await userEvent.click(screen.getByRole('button', { name: /Retomar/i }));

    await waitFor(() => expect(financeiroApi.recorrencias.retomar).toHaveBeenCalledWith('rec-1'));
    expect(notify).toHaveBeenCalledWith('success', 'Recorrência retomada.');
  }, 15000);

  it('notifies error when toggle fails', async () => {
    vi.mocked(financeiroApi.recorrencias.pausar).mockRejectedValueOnce(new Error('falha'));
    mockListar([recorrenciaPagar]);

    renderPage();

    await screen.findByText('Aluguel da sede');

    await userEvent.click(screen.getByRole('button', { name: /Pausar/i }));

    await waitFor(() => expect(notify).toHaveBeenCalledWith('error', 'Falha ao alterar status da recorrência.'));
  }, 15000);

  it('filters by tipo and status', async () => {
    mockListar([recorrenciaPagar, recorrenciaReceber]);

    renderPage();

    await screen.findByText('Aluguel da sede');

    await userEvent.click(screen.getByLabelText('Tipo'));
    await userEvent.click(await screen.findByRole('button', { name: 'Despesa' }));

    await waitFor(() =>
      expect(financeiroApi.recorrencias.listar).toHaveBeenLastCalledWith(
        expect.objectContaining({ tipo: 'Pagar' })
      )
    );

    await userEvent.click(screen.getByLabelText('Status'));
    await userEvent.click(await screen.findByRole('button', { name: 'Ativa' }));

    await waitFor(() =>
      expect(financeiroApi.recorrencias.listar).toHaveBeenLastCalledWith(
        expect.objectContaining({ ativa: true })
      )
    );
  }, 30000);

  it('renders error state with retry', async () => {
    vi.mocked(financeiroApi.recorrencias.listar)
      .mockRejectedValueOnce(new Error('Conexão falhou'))
      .mockResolvedValueOnce({
        items: [],
        page: 1,
        pageSize: 20,
        totalItems: 0,
        totalPages: 0,
        summary: { totalRegistros: 0, valorTotal: 0 }
      } as never);

    renderPage();

    expect(await screen.findByText('Falha ao carregar dados')).toBeInTheDocument();
    expect(screen.getByText(/Conex.o falhou/i)).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Tentar novamente' }));

    await waitFor(() => expect(financeiroApi.recorrencias.listar).toHaveBeenCalledTimes(2));
    expect(await screen.findByTestId('data-table-empty')).toBeInTheDocument();
  });

  it('applies dataReferenciaInicial date filter', async () => {
    mockListar([recorrenciaReceber]);
    renderPage();
    await screen.findByText('Contrato de consultoria');
    await selectDateInDateInput('Início de', '2026-07-01');
    await waitFor(() =>
      expect(financeiroApi.recorrencias.listar).toHaveBeenLastCalledWith(
        expect.objectContaining({ dataReferenciaInicial: '2026-07-01' })
      )
    );
  }, 20000);

  it('applies dataReferenciaFinal date filter', async () => {
    mockListar([recorrenciaReceber]);
    renderPage();
    await screen.findByText('Contrato de consultoria');
    await selectDateInDateInput('Início até', '2026-12-01');
    await waitFor(() =>
      expect(financeiroApi.recorrencias.listar).toHaveBeenLastCalledWith(
        expect.objectContaining({ dataReferenciaFinal: '2026-12-01' })
      )
    );
  }, 20000);

  it('triggers export and covers exportColumns lambdas including null pagadorNome and null dataFim', async () => {
    const { downloadBlob } = await import('../../shared/export/workbook');
    const itemNullFields = { ...recorrenciaPagar, pagadorNome: null, dataFim: null };
    mockListar([recorrenciaReceber, itemNullFields as unknown as typeof recorrenciaPagar]);
    renderPage();
    await screen.findByText('Contrato de consultoria');
    const prevCallCount = vi.mocked(downloadBlob).mock.calls.length;
    await userEvent.click(screen.getByRole('button', { name: /XLSX/i }));
    await waitFor(() =>
      expect(vi.mocked(downloadBlob).mock.calls.length).toBeGreaterThan(prevCallCount)
    );
  }, 15000);

  it('mostra o reembolso recorrente como receita ligada à despesa de origem, com links nos dois sentidos', async () => {
    const despesa = {
      ...recorrenciaPagar, id: 'rec-nextfit', descricao: 'Nextfit', valorLiquido: 271.9, diaOrdemMensal: 20,
      reembolsoRecorrente: { grupoReembolsoId: 'grp-1', valorTotal: 272, diaVencimento: 15, pagadoresNomes: ['Atitude Pilates'], recebedorNome: 'Michelle' }
    };
    const reembolso = {
      ...recorrenciaReceber, id: 'grp-1', contaOrigemTipo: 'ReembolsoRecorrente', descricao: 'Reembolso Nextfit', valorLiquido: 272,
      diaOrdemMensal: 15, pessoaNome: 'Atitude Pilates', pessoaSecundariaNome: 'Michelle', dataInicio: '2027-01-15', dataFim: '2027-06-15',
      grupoReembolsoId: 'grp-1', recorrenciaDespesaId: 'rec-nextfit', recorrenciaDespesaDescricao: 'Nextfit'
    };
    mockListar([despesa, reembolso]);

    renderPage();

    expect(await screen.findByText('Reembolso Nextfit')).toBeInTheDocument();
    expect(screen.getByText('Nextfit')).toBeInTheDocument();
    expect(screen.getByText(/Receita · reembolso recorrente/)).toBeInTheDocument();
    expect(screen.getByTestId('link-despesa-origem')).toHaveAttribute('href', '/recorrencias/rec-nextfit');
    expect(screen.getByTestId('link-reembolso-recorrente')).toHaveAttribute('href', '/recorrencias/reembolso/grp-1');
    expect(screen.getByText('15º dia')).toBeInTheDocument();
    // Receitas mensais somam o reembolso; o item não tem pausar (a regra é da despesa).
    expect(screen.getAllByText('R$272,00').length).toBeGreaterThan(0);
    expect(screen.getAllByRole('button', { name: 'Pausar' })).toHaveLength(1);
  });
});
