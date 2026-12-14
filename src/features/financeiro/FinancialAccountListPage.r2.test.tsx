import type { StatusContaCodigo } from '../../types/financeiro';
import React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { FinancialAccountListPage } from './FinancialAccountListPage';
import { useAuthStore } from '../../store/auth-store';
import { monthRangeIso, todayIso } from '../../shared/date';

vi.mock('../../shared/export/richExport', async () => {
  const actual = await vi.importActual<typeof import('../../shared/export/richExport')>('../../shared/export/richExport');
  return { ...actual, downloadRichExport: vi.fn() };
});

const baseItem = { id: '1', descricao: 'Aluguel', statusCodigo: 'PENDENTE', dataVencimento: '2026-04-10', ehRecorrente: false, valorLiquido: 120 };
const listResponse = { items: [baseItem], page: 1, pageSize: 10, totalItems: 1, totalPages: 1, summary: { totalRegistros: 1, valorTotal: 120 } };

function buildConfig(listFn: ReturnType<typeof vi.fn>) {
  return {
    key: 'contas-pagar' as const,
    tipo: 'pagar' as const,
    title: 'Contas a pagar',
    singularTitle: 'Conta a pagar',
    routeBase: '/contas-pagar',
    personLabel: 'Recebedor',
    personRole: 'recebedor' as const,
    defaultFilters: { page: 1, pageSize: 10, search: '', statusCodigo: ['PENDENTE', 'VENCIDA'] as StatusContaCodigo[] },
    defaultValues: {} as never,
    list: listFn as never,
    detail: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    liquidar: vi.fn().mockResolvedValue({ id: '1' }),
    estornar: vi.fn().mockResolvedValue({ id: '1' }),
    cancelar: vi.fn(),
    toFormValues: vi.fn(),
    loadPessoaOptions: vi.fn().mockResolvedValue([]),
    loadResponsavelOptions: vi.fn().mockResolvedValue([]),
    loadFormaPagamentoOptions: vi.fn().mockResolvedValue([{ label: 'Pix', value: 'fp1', ehCartao: false, baixarAutomaticamente: false }]),
    loadContaBancariaOptions: vi.fn().mockResolvedValue([{ label: 'Conta principal', value: 'cb1' }]),
    loadCartaoOptions: vi.fn(),
    loadRateioOptions: vi.fn(),
    buildSummaryItems: () => []
  };
}

describe('FinancialAccountListPage — rodada 2', () => {
  let queryClient: QueryClient;

  function renderPage(config: ReturnType<typeof buildConfig>) {
    return render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={['/contas-pagar']}>
          <Routes>
            <Route path="/contas-pagar" element={<FinancialAccountListPage config={config} />} />
            <Route path="/contas-pagar/:id" element={<p>tela de detalhe</p>} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>
    );
  }

  beforeEach(() => {
    queryClient = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 }, mutations: { retry: false } } });
    sessionStorage.clear();
    localStorage.clear();
    useAuthStore.setState({ currentUser: { userId: 'u1', displayName: 'Ana' } });
  });

  afterEach(() => {
    useAuthStore.setState({ currentUser: null });
  });

  it('R2-FE-01: "Liquidar" abre o modal sem navegar para o detalhe', async () => {
    renderPage(buildConfig(vi.fn().mockResolvedValue(listResponse)));
    await screen.findAllByText('Aluguel');

    await userEvent.click(screen.getByRole('button', { name: 'Liquidar' }));

    expect(await screen.findByText('Liquidar lançamento')).toBeInTheDocument();
    expect(screen.queryByText('tela de detalhe')).not.toBeInTheDocument();
  }, 30000);

  it('R2-FE-01: clicar na linha continua abrindo o detalhe', async () => {
    renderPage(buildConfig(vi.fn().mockResolvedValue(listResponse)));
    await userEvent.click((await screen.findAllByText('Aluguel'))[0]);
    expect(await screen.findByText('tela de detalhe')).toBeInTheDocument();
  }, 30000);

  it('R2-FE-02: liquidar invalida também dashboard, extrato, agenda e faturas', async () => {
    const config = buildConfig(vi.fn().mockResolvedValue(listResponse));
    const invalidate = vi.spyOn(queryClient, 'invalidateQueries');
    renderPage(config);
    await screen.findAllByText('Aluguel');

    await userEvent.click(screen.getByRole('button', { name: 'Liquidar' }));
    await screen.findByText('Liquidar lançamento');
    await userEvent.click(screen.getByRole('button', { name: 'Confirmar' }));

    await waitFor(() => expect(config.liquidar).toHaveBeenCalled());
    await waitFor(() => {
      const roots = invalidate.mock.calls.map(([filters]) => (filters?.queryKey as unknown[] | undefined)?.[0]);
      for (const root of ['contas-pagar', 'contas-receber', 'movimentacoes', 'dashboard', 'agenda', 'faturas']) {
        expect(roots).toContain(root);
      }
    });
  }, 30000);

  it('R2-FE-03: exportação usa o período do preset resolvido hoje, não as datas gravadas', async () => {
    const list = vi.fn().mockResolvedValue(listResponse);
    // Filtros persistidos com "Este mês" escolhido num mês anterior.
    sessionStorage.setItem('filters:u1:sem-espaco:contas-pagar', JSON.stringify({
      page: 1, pageSize: 10, search: '', statusCodigo: ['PENDENTE'],
      periodoPreset: 'esteMes', dataInicial: '2020-01-01', dataFinal: '2020-01-31'
    }));
    renderPage(buildConfig(list));
    await screen.findAllByText('Aluguel');

    list.mockClear();
    await userEvent.click(screen.getByRole('button', { name: /Exportar XLSX/i }));

    const { start, end } = monthRangeIso(todayIso(), 0);
    await waitFor(() => expect(list).toHaveBeenCalled());
    const exported = list.mock.calls.at(-1)![0] as Record<string, unknown>;
    expect(exported.dataInicial).toBe(start);
    expect(exported.dataFinal).toBe(end);
    expect(exported).not.toHaveProperty('periodoPreset');
  }, 30000);

  it('R2-FE-17: carregar uma visão não mantém filtros que ela não tinha', async () => {
    const list = vi.fn().mockResolvedValue(listResponse);
    sessionStorage.setItem('filters:u1:sem-espaco:contas-pagar', JSON.stringify({
      page: 3, pageSize: 10, search: '', statusCodigo: ['PENDENTE'], numeroDocumento: 'NF-123', ehRecorrente: true
    }));
    localStorage.setItem('saved-views:u1:sem-espaco:contas-pagar', JSON.stringify([
      { id: 'v1', name: 'Só vencidas', filters: { search: '', statusCodigo: ['VENCIDA'] }, createdAt: '2026-09-13T00:00:00Z' }
    ]));
    renderPage(buildConfig(list));
    await screen.findAllByText('Aluguel');

    await userEvent.click(screen.getByLabelText('Visões salvas'));
    await userEvent.click(await screen.findByRole('button', { name: 'Só vencidas' }));

    await waitFor(() => expect(list).toHaveBeenLastCalledWith(expect.objectContaining({ statusCodigo: ['VENCIDA'], page: 1 })));
    const applied = list.mock.calls.at(-1)![0] as Record<string, unknown>;
    expect(applied.numeroDocumento).toBeUndefined();
    expect(applied.ehRecorrente).toBeUndefined();
  }, 30000);

  it('R2-FE-03: visão salva com preset não grava as datas do dia', async () => {
    sessionStorage.setItem('filters:u1:sem-espaco:contas-pagar', JSON.stringify({
      page: 1, pageSize: 10, search: '', statusCodigo: ['PENDENTE'],
      periodoPreset: 'hoje', dataInicial: '2020-01-01', dataFinal: '2020-01-01'
    }));
    renderPage(buildConfig(vi.fn().mockResolvedValue(listResponse)));
    await screen.findAllByText('Aluguel');

    await userEvent.click(screen.getByLabelText('Visões salvas'));
    await userEvent.click(await screen.findByText('Salvar visão atual'));
    await userEvent.type(screen.getByPlaceholderText('Nome da visão...'), 'Hoje');
    await userEvent.click(screen.getByRole('button', { name: 'Salvar' }));

    const saved = JSON.parse(localStorage.getItem('saved-views:u1:sem-espaco:contas-pagar') ?? '[]') as Array<{ filters: Record<string, unknown> }>;
    expect(saved[0].filters.periodoPreset).toBe('hoje');
    expect(saved[0].filters).not.toHaveProperty('dataInicial');
    expect(saved[0].filters).not.toHaveProperty('dataFinal');
  }, 30000);

  it('compra no cartão aponta para a fatura dela; a conta da fatura e contas com forma de cartão sem cartão continuam liquidáveis', async () => {
    const config = buildConfig(vi.fn().mockResolvedValue({
      ...listResponse,
      items: [
        { ...baseItem, id: '1', descricao: 'Mercado no cartão', formaPagamentoId: 'fp-cartao', cartaoId: 'c1', faturaCartaoId: 'fat-7', ehContaDaFatura: false },
        { ...baseItem, id: '2', descricao: 'Fatura do cartão', formaPagamentoId: 'fp-cartao', cartaoId: null, faturaCartaoId: 'fat-7', ehContaDaFatura: true },
        { ...baseItem, id: '3', descricao: 'Aluguel no pix', formaPagamentoId: 'fp1', cartaoId: null, faturaCartaoId: null, ehContaDaFatura: false }
      ],
      totalItems: 3
    }));
    config.loadFormaPagamentoOptions = vi.fn().mockResolvedValue([
      { label: 'Pix', value: 'fp1', ehCartao: false, baixarAutomaticamente: false },
      { label: 'Crédito', value: 'fp-cartao', ehCartao: true, baixarAutomaticamente: false }
    ]);
    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={['/contas-pagar']}>
          <Routes>
            <Route path="/contas-pagar" element={<FinancialAccountListPage config={config} />} />
            <Route path="/faturas/:id" element={<p>tela da fatura</p>} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>
    );
    await screen.findAllByText('Mercado no cartão');

    // A regra vem de `cartaoId`/`ehContaDaFatura`, não da forma de pagamento: só a compra perde o "Liquidar".
    expect(screen.getAllByRole('button', { name: 'Liquidar' })).toHaveLength(2);
    expect(screen.getAllByRole('button', { name: 'Compra no cartão: pague pela fatura' })).toHaveLength(1);
    expect(screen.getByText('Fatura')).toBeInTheDocument();
    expect(screen.queryByRole('checkbox', { name: 'Selecionar Mercado no cartão' })).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Compra no cartão: pague pela fatura' }));
    expect(await screen.findByText('tela da fatura')).toBeInTheDocument();
  }, 30000);

  it('S11: "Duplicar" pede o lançamento rápido com os dados da linha, sem abrir o detalhe', async () => {
    const { useQuickLaunchStore } = await import('../../store/quick-launch-store');
    useQuickLaunchStore.getState().consume();
    renderPage(buildConfig(vi.fn().mockResolvedValue({
      ...listResponse,
      items: [{ ...baseItem, recebedorId: 'p1', recebedorNome: 'Imobiliária', formaPagamentoId: 'fp1' }]
    })));
    await screen.findAllByText('Aluguel');
    await userEvent.click(screen.getAllByRole('button', { name: 'Duplicar' })[0]);
    expect(useQuickLaunchStore.getState().request).toEqual(expect.objectContaining({
      tipo: 'pagar',
      initialValues: expect.objectContaining({ descricao: 'Aluguel', valor: 120, pessoaId: 'p1', formaPagamentoId: 'fp1' })
    }));
    expect(screen.queryByText('tela de detalhe')).not.toBeInTheDocument();
    useQuickLaunchStore.getState().consume();
  }, 30000);
});
