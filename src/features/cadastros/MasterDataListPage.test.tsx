import React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { MasterDataListPage } from './MasterDataListPage';
import { estimateActionsColumnWidth } from './master-data-list-helpers';
import { notify, useNotificationStore } from '../../store/notification-store';
import { loteApi } from '../../services/http/lote-api';

vi.mock('../../store/notification-store', async () => {
  const actual = await vi.importActual<typeof import('../../store/notification-store')>('../../store/notification-store');
  return { ...actual, notify: vi.fn() };
});

function createTestQueryClient() {
  return new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 }, mutations: { retry: false } } });
}

function renderWithProviders(ui: Parameters<typeof render>[0], qc?: QueryClient) {
  const queryClient = qc ?? createTestQueryClient();
  const Wrapper = ({ children }: { children: React.ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
  return render(ui, { wrapper: Wrapper });
}

describe('MasterDataListPage', () => {
  function renderComAcao(rowAction: Record<string, unknown>) {
    const list = vi.fn().mockResolvedValue({
      items: [{ id: '1', nome: 'Conta Nubank', ativo: true }],
      page: 1, pageSize: 10, totalItems: 1, totalPages: 1
    });
    renderWithProviders(
      <MemoryRouter>
        <MasterDataListPage config={{
          key: 'test-acoes',
          title: 'Contas',
          singularTitle: 'Conta',
          routeBase: '/contas',
          emptyMessage: 'Vazio',
          columns: [{ title: 'Nome', dataIndex: 'nome', key: 'nome' }],
          filters: [],
          fields: [],
          schema: {} as never,
          defaultFilters: { page: 1, pageSize: 10 },
          defaultValues: {},
          list,
          detail: vi.fn(),
          create: vi.fn(),
          update: vi.fn(),
          toFormValues: vi.fn(),
          rowActions: [rowAction as never]
        }} />
      </MemoryRouter>
    );
    return { list };
  }

  it('ação de linha recusada pela API mostra a mensagem em vez de rejeição silenciosa (BUG-27)', async () => {
    const onClick = vi.fn().mockRejectedValue(new Error('Conta bancária em uso por lançamentos.'));
    renderComAcao({ key: 'toggle-status', label: 'Ativar', onClick });
    await userEvent.click(await screen.findByRole('button', { name: 'Ativar' }));
    await waitFor(() =>
      expect(notify).toHaveBeenCalledWith('error', 'Não foi possível concluir "Ativar"', 'Conta bancária em uso por lançamentos.')
    );
  }, 20000);

  it('inativar pede confirmação antes de chamar a API (BUG-27)', async () => {
    const onClick = vi.fn().mockResolvedValue(undefined);
    const { list } = renderComAcao({
      key: 'toggle-status',
      label: 'Inativar',
      onClick,
      confirm: (r: { nome: string }) => ({ title: 'Inativar registro', body: `Inativar ${r.nome}?`, confirmLabel: 'Sim, inativar' })
    });
    await userEvent.click(await screen.findByRole('button', { name: 'Inativar' }));
    expect(onClick).not.toHaveBeenCalled();
    expect(screen.getByText('Inativar Conta Nubank?')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
    expect(onClick).not.toHaveBeenCalled();

    await userEvent.click(screen.getByRole('button', { name: 'Inativar' }));
    await userEvent.click(screen.getByRole('button', { name: 'Sim, inativar' }));
    await waitFor(() => expect(onClick).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(list).toHaveBeenCalledTimes(2));
  }, 20000);

  it('estimates a wider actions column for long labels', () => {
    expect(
      estimateActionsColumnWidth([
        { key: 'editar', label: 'Editar' },
        { key: 'gerar', label: 'Gerar conta a pagar' }
      ])
    ).toBeGreaterThanOrEqual(100);
  });

  it('loads data, reacts to filters and executes row actions', async () => {
    const list = vi
      .fn()
      .mockResolvedValueOnce({
        items: [{ id: '1', nome: 'Pessoa Exemplo', ativo: true }],
        page: 1,
        pageSize: 10,
        totalItems: 1,
        totalPages: 1,
        summary: {
          totalRegistros: 1,
          valorTotalEstimado: 4500
        }
      })
      .mockResolvedValue({
        items: [{ id: '1', nome: 'Pessoa Exemplo', ativo: true }],
        page: 1,
        pageSize: 10,
        totalItems: 1,
        totalPages: 1,
        summary: {
          totalRegistros: 1,
          valorTotalEstimado: 4500
        }
      });
    const onToggle = vi.fn().mockResolvedValue(undefined);

    renderWithProviders(
      <MemoryRouter>
        <MasterDataListPage
          config={{
            key: 'pessoas',
            title: 'Pessoas',
            singularTitle: 'Pessoa',
            routeBase: '/pessoas',
            emptyMessage: 'Vazio',
            columns: [{ title: 'Nome', dataIndex: 'nome', key: 'nome' }],
            filters: [{ name: 'search', label: 'Busca', kind: 'text', placeholder: 'Buscar' }],
            fields: [],
            schema: {} as never,
            defaultFilters: { page: 1, pageSize: 10, search: '' },
            defaultValues: {},
            list,
            detail: vi.fn(),
            create: vi.fn(),
            update: vi.fn(),
            toFormValues: vi.fn(),
            rowActions: [{ key: 'toggle', label: 'Alternar', onClick: onToggle }],
            buildSummaryItems: (summary) => [
              { key: 'registros', label: 'Registros filtrados', value: String((summary as { totalRegistros: number }).totalRegistros) }
            ]
          }}
        />
      </MemoryRouter>
    );

    expect(await screen.findByText('Pessoa Exemplo')).toBeInTheDocument();
    expect(screen.getByText('Registros filtrados')).toBeInTheDocument();

    await userEvent.type(screen.getByPlaceholderText('Buscar'), 'cliente');

    await waitFor(() =>
      expect(list).toHaveBeenLastCalledWith(expect.objectContaining({ search: 'cliente' }))
    );
    // PERF-02: uma requisição para "cliente", não uma por tecla.
    expect(list.mock.calls.filter(([filters]) => filters.search && filters.search !== 'cliente')).toHaveLength(0);

    await userEvent.click(await screen.findByRole('button', { name: 'Alternar' }));

    await waitFor(() => expect(onToggle).toHaveBeenCalled());
  }, 40000);

  it('renders error state and supports link actions', async () => {
    const list = vi.fn().mockRejectedValue(new Error('Falha controlada'));

    renderWithProviders(
      <MemoryRouter>
        <MasterDataListPage
          config={{
            key: 'formas-pagamento',
            title: 'Formas',
            singularTitle: 'Forma',
            routeBase: '/formas-pagamento',
            emptyMessage: 'Vazio',
            columns: [{ title: 'Nome', dataIndex: 'nome', key: 'nome' }],
            filters: [{ name: 'ativo', label: 'Status', kind: 'select', options: [{ label: 'Todos', value: '' }] }],
            fields: [],
            schema: {} as never,
            defaultFilters: { page: 1, pageSize: 10 },
            defaultValues: {},
            list,
            detail: vi.fn(),
            create: vi.fn(),
            update: vi.fn(),
            toFormValues: vi.fn(),
            rowActions: [{ key: 'edit', label: 'Editar', href: (record) => `/formas-pagamento/${record.id}` }]
          }}
        />
      </MemoryRouter>
    );

    expect(await screen.findByText('Falha ao carregar dados')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Novo cadastro' })).toBeInTheDocument();
  });

  it('reloads data when the module config changes', async () => {
    const pessoasList = vi.fn().mockResolvedValue({
      items: [{ id: '1', nome: 'Pessoa Exemplo', ativo: true }],
      page: 1,
      pageSize: 10,
      totalItems: 1,
      totalPages: 1
    });
    let resolveFormas: ((value: unknown) => void) | undefined;
    const formasList = vi.fn().mockReturnValue(
      new Promise((resolve) => {
        resolveFormas = resolve;
      })
    );

    const { rerender } = renderWithProviders(
      <MemoryRouter>
        <MasterDataListPage
          config={{
            key: 'pessoas',
            title: 'Pessoas',
            singularTitle: 'Pessoa',
            routeBase: '/pessoas',
            emptyMessage: 'Vazio',
            columns: [{ title: 'Nome', dataIndex: 'nome', key: 'nome' }],
            filters: [{ name: 'search', label: 'Busca', kind: 'text', placeholder: 'Buscar' }],
            fields: [],
            schema: {} as never,
            defaultFilters: { page: 1, pageSize: 10, search: '' },
            defaultValues: {},
            list: pessoasList,
            detail: vi.fn(),
            create: vi.fn(),
            update: vi.fn(),
            toFormValues: vi.fn()
          }}
        />
      </MemoryRouter>
    );

    expect(await screen.findByText('Pessoa Exemplo')).toBeInTheDocument();

    rerender(
      <MemoryRouter>
        <MasterDataListPage
          config={{
            key: 'formas-pagamento',
            title: 'Formas de pagamento',
            singularTitle: 'Forma de pagamento',
            routeBase: '/formas-pagamento',
            emptyMessage: 'Vazio',
            columns: [{ title: 'Nome', dataIndex: 'nome', key: 'nome' }],
            filters: [{ name: 'search', label: 'Busca', kind: 'text', placeholder: 'Buscar forma' }],
            fields: [],
            schema: {} as never,
            defaultFilters: { page: 1, pageSize: 10, search: '' },
            defaultValues: {},
            list: formasList,
            detail: vi.fn(),
            create: vi.fn(),
            update: vi.fn(),
            toFormValues: vi.fn()
          }}
        />
      </MemoryRouter>
    );

    expect(screen.queryByText('Pessoa Exemplo')).not.toBeInTheDocument();

    resolveFormas?.({
      items: [{ id: 'fp-1', nome: 'Pix', tipo: 'Pix', ehCartao: false, baixarAutomaticamente: false, ativo: true }],
      page: 1,
      pageSize: 10,
      totalItems: 1,
      totalPages: 1
    });

    expect(await screen.findByText('Pix')).toBeInTheDocument();
    expect(formasList).toHaveBeenCalledWith(expect.objectContaining({ search: '' }));
  }, 20000);

  it('renders key-based action icons: toggle-status (Ativar/Pausar), editar, gerar-conta-pagar, ver-conta-pagar, danger default', async () => {
    const list = vi.fn().mockResolvedValue({
      items: [
        { id: '1', nome: 'Ativo', ativo: true },
        { id: '2', nome: 'Inativo', ativo: false }
      ],
      page: 1, pageSize: 10, totalItems: 2, totalPages: 1
    });
    renderWithProviders(
      <MemoryRouter>
        <MasterDataListPage config={{
          key: 'test-icons',
          title: 'Teste',
          singularTitle: 'Teste',
          routeBase: '/teste',
          emptyMessage: 'Vazio',
          columns: [{ title: 'Nome', dataIndex: 'nome', key: 'nome' }],
          filters: [],
          fields: [],
          schema: {} as never,
          defaultFilters: { page: 1, pageSize: 10 },
          defaultValues: {},
          list,
          detail: vi.fn(),
          create: vi.fn(),
          update: vi.fn(),
          toFormValues: vi.fn(),
          rowActions: [
            { key: 'toggle-status', label: (r: { ativo: boolean }) => r.ativo ? 'Pausar' : 'Ativar', onClick: vi.fn() },
            { key: 'editar', label: 'Editar', onClick: vi.fn() },
            { key: 'gerar-conta-pagar', label: 'Gerar CP', onClick: vi.fn() },
            { key: 'ver-conta-pagar', label: 'Ver CP', href: (r: { id: string }) => `/teste/${r.id}` },
            { key: 'custom', label: 'Custom', icon: <span>★</span>, onClick: vi.fn() },
            { key: 'fn-icon', label: 'FnIcon', icon: (r: { ativo: boolean }) => <span>{r.ativo ? '✓' : '✗'}</span>, onClick: vi.fn() },
            { key: 'perigo', label: 'Perigo', danger: true, onClick: vi.fn() }
          ]
        }} />
      </MemoryRouter>
    );

    await screen.findByText('Ativo');
    expect(screen.getAllByRole('button', { name: 'Pausar' })).toHaveLength(1);
    expect(screen.getAllByRole('button', { name: 'Ativar' })).toHaveLength(1);
    expect(screen.getAllByRole('button', { name: 'Editar' })).toHaveLength(2);
    expect(screen.getAllByRole('button', { name: 'Gerar CP' })).toHaveLength(2);
    expect(screen.getAllByRole('link', { name: 'Ver CP' })).toHaveLength(2);
    expect(screen.getAllByRole('button', { name: 'Custom' })).toHaveLength(2);
    expect(screen.getAllByRole('button', { name: 'FnIcon' })).toHaveLength(2);
    expect(screen.getAllByRole('button', { name: 'Perigo' })).toHaveLength(2);
  }, 20000);

  it('covers asMultiValue with array and boolean/number defaults and resolveFilterValue for multiselect', async () => {
    const list = vi.fn().mockResolvedValue({
      items: [{ id: '1', nome: 'X', ativo: true }],
      page: 1, pageSize: 10, totalItems: 1, totalPages: 1
    });
    renderWithProviders(
      <MemoryRouter>
        <MasterDataListPage config={{
          key: 'test-filter-types',
          title: 'Filtros',
          singularTitle: 'Filtro',
          routeBase: '/filtros',
          emptyMessage: 'Vazio',
          columns: [{ title: 'Nome', dataIndex: 'nome', key: 'nome' }],
          filters: [
            {
              name: 'tipo',
              label: 'Tipo',
              kind: 'multiselect' as const,
              options: [{ label: 'A', value: 'a' }, { label: 'B', value: 'b' }]
            },
            {
              name: 'ativo',
              label: 'Ativo',
              kind: 'select' as const,
              options: [{ label: 'Sim', value: true as never }, { label: 'Não', value: false as never }]
            }
          ],
          fields: [],
          schema: {} as never,
          defaultFilters: { page: 1, pageSize: 10, tipo: ['a', 'b'], ativo: true },
          defaultValues: {},
          list,
          detail: vi.fn(),
          create: vi.fn(),
          update: vi.fn(),
          toFormValues: vi.fn()
        }} />
      </MemoryRouter>
    );

    await screen.findByText('X');

    // The multiselect filter should show "2 selecionados" since defaultFilters has ['a','b']
    expect(screen.getByText('2 selecionados')).toBeInTheDocument();

    // Click the multiselect to open and then click B to deselect it (leaves only 'a')
    const tipoBtn = screen.getByRole('button', { name: 'Tipo' });
    await userEvent.click(tipoBtn);
    await userEvent.click(await screen.findByRole('button', { name: 'B' }));

    await waitFor(() =>
      expect(list).toHaveBeenLastCalledWith(expect.objectContaining({ tipo: ['a'] }))
    );
  }, 20000);

  it('covers resolveFilterValue with boolean option (select) and isVisible/disabled on row actions', async () => {
    const list = vi.fn().mockResolvedValue({
      items: [{ id: '1', nome: 'Y', ativo: true }],
      page: 1, pageSize: 10, totalItems: 1, totalPages: 1
    });
    renderWithProviders(
      <MemoryRouter>
        <MasterDataListPage config={{
          key: 'test-bool-filter',
          title: 'Bool',
          singularTitle: 'Bool',
          routeBase: '/bool',
          emptyMessage: 'Vazio',
          columns: [{ title: 'Nome', dataIndex: 'nome', key: 'nome' }],
          filters: [
            {
              name: 'ativo',
              label: 'Status',
              kind: 'select' as const,
              options: [{ label: 'Ativo', value: true as never }, { label: 'Inativo', value: false as never }]
            }
          ],
          fields: [],
          schema: {} as never,
          defaultFilters: { page: 1, pageSize: 10 },
          defaultValues: {},
          list,
          detail: vi.fn(),
          create: vi.fn(),
          update: vi.fn(),
          toFormValues: vi.fn(),
          rowActions: [
            { key: 'visivel', label: 'Visível', onClick: vi.fn(), isVisible: () => true },
            { key: 'oculto', label: 'Oculto', onClick: vi.fn(), isVisible: () => false },
            { key: 'desab', label: 'Desabilitado', onClick: vi.fn(), disabled: () => true }
          ]
        }} />
      </MemoryRouter>
    );

    await screen.findByText('Y');

    // isVisible=false → button not rendered
    expect(screen.queryByRole('button', { name: 'Oculto' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Visível' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Desabilitado' })).toBeDisabled();

    // Click select filter to trigger resolveFilterValue with boolean options
    await userEvent.click(screen.getByRole('button', { name: 'Status' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Ativo' }));

    await waitFor(() =>
      expect(list).toHaveBeenLastCalledWith(expect.objectContaining({ ativo: true }))
    );
  }, 20000);

  it('exclui pessoas em lote: prévia com memória removida, uma confirmação e aviso com Desfazer', async () => {
    useNotificationStore.getState().clear();
    const list = vi.fn().mockResolvedValue({
      items: [{ id: 'p1', nome: 'Leroy merlin', ativo: true }, { id: 'p2', nome: 'UOL', ativo: true }],
      page: 1, pageSize: 10, totalItems: 2, totalPages: 1
    });
    const executar = vi.spyOn(loteApi, 'executar').mockImplementation(async (_recurso, itens, opcoes) => ({
      operacaoId: opcoes.simular ? null : 'op-7',
      simulado: opcoes.simular,
      atomico: false,
      total: itens.length,
      ok: itens.length,
      recusados: 0,
      erros: 0,
      itens: itens.map((item, indice) => ({ indice, status: 'ok' as const, id: item.id, detalhe: 'memória de estabelecimento removida (1)' }))
    }));
    renderWithProviders(
      <MemoryRouter>
        <MasterDataListPage config={{
          key: 'pessoas-lote',
          title: 'Pessoas',
          singularTitle: 'Pessoa',
          routeBase: '/pessoas',
          emptyMessage: 'Vazio',
          columns: [{ title: 'Nome', dataIndex: 'nome', key: 'nome' }],
          filters: [],
          fields: [],
          schema: {} as never,
          defaultFilters: { page: 1, pageSize: 10 },
          defaultValues: {},
          list,
          detail: vi.fn(),
          create: vi.fn(),
          update: vi.fn(),
          toFormValues: vi.fn(),
          lote: { recurso: 'pessoas', acoes: [{ acao: 'excluir', label: 'Excluir', icon: 'delete', danger: true, sucesso: 'movida(s) para a lixeira' }] }
        }} />
      </MemoryRouter>
    );

    await userEvent.click((await screen.findAllByRole('checkbox', { name: 'Selecionar Leroy merlin' }))[0]);
    await userEvent.click(screen.getAllByRole('checkbox', { name: 'Selecionar UOL' })[0]);
    await userEvent.click(screen.getByRole('button', { name: 'Excluir' }));

    expect(await screen.findByText('2 de 2 podem ser processados')).toBeInTheDocument();
    expect(screen.getAllByText('memória de estabelecimento removida (1)')).toHaveLength(2);
    await userEvent.click(screen.getByRole('button', { name: 'Excluir 2' }));

    await waitFor(() => expect(executar).toHaveBeenLastCalledWith('pessoas', [{ acao: 'excluir', id: 'p1' }, { acao: 'excluir', id: 'p2' }], { simular: false }));
    await waitFor(() => expect(useNotificationStore.getState().queue.some((n) => n.title === '2 movida(s) para a lixeira.' && n.action?.label === 'Desfazer')).toBe(true));
    executar.mockRestore();
  }, 20000);
});
