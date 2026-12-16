import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AppDataTable, type TableColumnsType } from './AppDataTable';

type Row = {
  id: string;
  name: string;
  nested?: {
    city?: string;
  };
};

const columns: TableColumnsType<Row> = [
  {
    key: 'name',
    dataIndex: 'name',
    title: 'Nome'
  }
];

describe('AppDataTable', () => {
  it('renders a skeleton on the first load (UX-W-11/PROD-05)', () => {
    render(
      <AppDataTable<Row>
        columns={columns}
        dataSource={[]}
        rowKey="id"
        loading
      />
    );

    const skeleton = screen.getByTestId('data-table-skeleton');
    expect(skeleton).toHaveAttribute('aria-busy', 'true');
    expect(screen.getByText('Carregando registros…')).toBeInTheDocument();
  });

  it('renders the empty state', () => {
    render(
      <AppDataTable<Row>
        columns={columns}
        dataSource={[]}
        rowKey="id"
        emptyMessage="Nenhum dado disponivel."
      />
    );

    expect(screen.getByTestId('data-table-empty')).toBeInTheDocument();
    expect(screen.getByText('Nenhum dado disponivel.')).toBeInTheDocument();
  });

  it('renders the error state and retry action', async () => {
    const onRetry = vi.fn();
    const user = userEvent.setup();

    render(
      <AppDataTable<Row>
        columns={columns}
        dataSource={[]}
        rowKey="id"
        errorMessage="Falha no backend."
        onRetry={onRetry}
      />
    );

    await user.click(screen.getByRole('button', { name: 'Tentar novamente' }));

    expect(screen.getByTestId('page-state-error')).toBeInTheDocument();
    expect(onRetry).toHaveBeenCalledOnce();
  });

  it('renders table rows when data is available', () => {
    render(
      <AppDataTable<Row>
        columns={columns}
        dataSource={[{ id: '1', name: 'Registro base' }]}
        rowKey="id"
      />
    );

    expect(screen.getByRole('table')).toBeInTheDocument();
    expect(screen.getByText('Registro base')).toBeInTheDocument();
  });

  it('emits server-side sort intent when clicking the column header', async () => {
    const user = userEvent.setup();
    const onTableChange = vi.fn();

    render(
      <AppDataTable<Row>
        columns={columns}
        dataSource={[
          { id: '2', name: 'Zulu' },
          { id: '1', name: 'Alpha' }
        ]}
        rowKey="id"
        onTableChange={onTableChange}
        pagination={{ current: 1, pageSize: 20, total: 2 }}
      />
    );

    await user.click(screen.getByText('Nome'));
    await waitFor(() => {
      expect(onTableChange).toHaveBeenCalledWith(
        expect.objectContaining({ current: 1, pageSize: 20 }),
        {},
        expect.objectContaining({ columnKey: 'name', order: 'ascend' })
      );
    });
  });

  it('cycles server-side sorting and clears the sorter on the third click', async () => {
    const user = userEvent.setup();
    const onTableChange = vi.fn();

    render(
      <AppDataTable<Row>
        columns={columns}
        dataSource={[{ id: '1', name: 'Alpha' }]}
        rowKey="id"
        onTableChange={onTableChange}
        pagination={{ current: 3, pageSize: 20, total: 80 }}
      />
    );

    const header = screen.getByRole('button', { name: /Nome/i });
    await user.click(header);
    await user.click(header);
    await user.click(header);

    expect(onTableChange).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({ current: 1, pageSize: 20 }),
      {},
      expect.objectContaining({ columnKey: 'name', field: 'name', order: 'ascend' })
    );
    expect(onTableChange).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({ current: 1, pageSize: 20 }),
      {},
      expect.objectContaining({ columnKey: 'name', field: 'name', order: 'descend' })
    );
    expect(onTableChange).toHaveBeenNthCalledWith(
      3,
      expect.objectContaining({ current: 1, pageSize: 20 }),
      {},
      expect.objectContaining({ columnKey: undefined, field: undefined, order: undefined })
    );
  });

  it('emits pagination and page-size changes with the active sorter', async () => {
    const user = userEvent.setup();
    const onTableChange = vi.fn();

    render(
      <AppDataTable<Row>
        columns={columns}
        dataSource={[{ id: '1', name: 'Alpha' }]}
        rowKey="id"
        onTableChange={onTableChange}
        pagination={{
          current: 1,
          pageSize: 20,
          total: 60,
          showSizeChanger: true,
          pageSizeOptions: ['20', '50'],
          showTotal: (total, range) => `${range[0]}-${range[1]} / ${total}`
        }}
      />
    );

    await user.click(screen.getByRole('button', { name: /Nome/i }));
    await user.click(screen.getByRole('button', { name: /Pr.xima/i }));
    await user.click(screen.getByRole('button', { name: /Registros por p.gina/i }));
    await user.click(screen.getByRole('button', { name: /50 \/ p.gina/i }));

    expect(screen.getByText('1-20 / 60')).toBeInTheDocument();
    expect(onTableChange).toHaveBeenCalledWith(
      expect.objectContaining({ current: 2, pageSize: 20 }),
      {},
      expect.objectContaining({ columnKey: 'name', field: 'name', order: 'ascend' })
    );
    expect(onTableChange).toHaveBeenCalledWith(
      expect.objectContaining({ current: 1, pageSize: 50 }),
      {},
      expect.objectContaining({ columnKey: 'name', field: 'name', order: 'ascend' })
    );
  });

  it('renders nested columns, blank fallback and row keys from a callback', () => {
    const nestedColumns: TableColumnsType<Row> = [
      {
        title: 'Pessoa',
        children: [
          {
            key: 'name',
            dataIndex: 'name',
            title: 'Nome'
          },
          {
            key: 'city',
            dataIndex: ['nested', 'city'],
            title: 'Cidade'
          }
        ]
      }
    ];

    render(
      <AppDataTable<Row>
        columns={nestedColumns}
        dataSource={[
          { id: '1', name: 'Alpha', nested: { city: 'Curitiba' } },
          { id: '2', name: '', nested: {} }
        ]}
        rowKey={(record) => `row-${record.id}`}
      />
    );

    expect(screen.getByText('Curitiba')).toBeInTheDocument();
    expect(screen.getByText('Alpha')).toBeInTheDocument();
    expect(screen.getAllByText('-')).toHaveLength(2);
  });

  it('renders the compact card layout when the viewport is narrow', () => {
    const originalMatchMedia = window.matchMedia;
    Object.defineProperty(window, 'matchMedia', {
      configurable: true,
      writable: true,
      value: vi.fn().mockReturnValue({
        matches: true,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn()
      })
    });

    render(
      <AppDataTable<Row>
        columns={[
          ...columns,
          {
            key: 'actions',
            title: 'ACOES',
            sorter: false,
            render: () => <a href="/detalhe">Abrir</a>
          }
        ]}
        dataSource={[{ id: '1', name: 'Alpha' }]}
        rowKey="id"
      />
    );

    expect(screen.queryByRole('table')).not.toBeInTheDocument();
    // Sem rótulos "CAMPO: valor" no card: a primeira coluna vira o título.
    expect(screen.getByText('Alpha').closest('[data-mobile-slot="title"]')).not.toBeNull();
    expect(screen.getByRole('link', { name: 'Abrir' })).toHaveAttribute('href', '/detalhe');

    Object.defineProperty(window, 'matchMedia', {
      configurable: true,
      writable: true,
      value: originalMatchMedia
    });
  });

  it('renders compact hybrid layout with mobileRole columns (parsedDate=truthy)', () => {
    const originalMatchMedia = window.matchMedia;
    Object.defineProperty(window, 'matchMedia', {
      configurable: true,
      writable: true,
      value: vi.fn().mockReturnValue({
        matches: true,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn()
      })
    });

    type FinRow = { id: string; data: string; titulo: string; sub: string; valor: string; status: string; detalhe: string };
    const finColumns = [
      { key: 'data', dataIndex: 'data', title: 'Data', mobileRole: 'date' as const },
      { key: 'titulo', dataIndex: 'titulo', title: 'Título', mobileRole: 'title' as const },
      { key: 'sub', dataIndex: 'sub', title: 'Sub', mobileRole: 'subtitle' as const },
      { key: 'valor', dataIndex: 'valor', title: 'Valor', mobileRole: 'value' as const },
      { key: 'status', dataIndex: 'status', title: 'Status', mobileRole: 'status' as const },
      { key: 'detalhe', dataIndex: 'detalhe', title: 'Detalhe' },
      { key: 'actions', title: 'Ações', sorter: false as const, render: () => <button type="button">Ver</button> }
    ];

    render(
      <AppDataTable<FinRow>
        columns={finColumns}
        dataSource={[{ id: '1', data: '2026-07-15', titulo: 'Aluguel', sub: 'Desc', valor: 'R$100', status: 'Pendente', detalhe: 'Ref 123' }]}
        rowKey="id"
      />
    );

    expect(screen.queryByRole('table')).not.toBeInTheDocument();
    expect(screen.getByText('Aluguel')).toBeInTheDocument();
    // Sem bloco de data: data pequena na linha de metadados, sem rótulos visíveis.
    const meta = document.querySelector('[data-mobile-slot="meta"]')!;
    expect(meta).toHaveTextContent('15 jul');
    expect(meta).toHaveTextContent('Ref 123');
    expect(screen.getByText('Detalhe:', { exact: false })).toHaveClass('sr-only');
    expect(screen.getByText('Desc').closest('[data-mobile-slot="subtitle"]')).not.toBeNull();
    expect(screen.getByText('Pendente').closest('[data-mobile-slot="status"]')).not.toBeNull();
    expect(screen.getByRole('button', { name: 'Ver' })).toBeInTheDocument();

    Object.defineProperty(window, 'matchMedia', { configurable: true, writable: true, value: originalMatchMedia });
  });

  it('renders compact hybrid layout with unparseable date (parsedDate=null)', () => {
    const originalMatchMedia = window.matchMedia;
    Object.defineProperty(window, 'matchMedia', {
      configurable: true,
      writable: true,
      value: vi.fn().mockReturnValue({
        matches: true,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn()
      })
    });

    type FinRow = { id: string; data: string; titulo: string };
    const finColumns = [
      { key: 'data', dataIndex: 'data', title: 'Data', mobileRole: 'date' as const },
      { key: 'titulo', dataIndex: 'titulo', title: 'Título', mobileRole: 'title' as const }
    ];

    render(
      <AppDataTable<FinRow>
        columns={finColumns}
        dataSource={[{ id: '1', data: 'texto-invalido', titulo: 'Conta XYZ' }]}
        rowKey="id"
      />
    );

    expect(screen.getByText('Conta XYZ')).toBeInTheDocument();
    expect(screen.getByText('texto-invalido')).toBeInTheDocument();

    Object.defineProperty(window, 'matchMedia', { configurable: true, writable: true, value: originalMatchMedia });
  });

  it('renders compact hybrid layout without dateCol and without valueCol/statusCol', () => {
    const originalMatchMedia = window.matchMedia;
    Object.defineProperty(window, 'matchMedia', {
      configurable: true,
      writable: true,
      value: vi.fn().mockReturnValue({
        matches: true,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn()
      })
    });

    type TitleRow = { id: string; titulo: string };
    const finColumns = [
      { key: 'titulo', dataIndex: 'titulo', title: 'Título', mobileRole: 'title' as const }
    ];

    render(
      <AppDataTable<TitleRow>
        columns={finColumns}
        dataSource={[{ id: '1', titulo: 'Só título' }]}
        rowKey="id"
      />
    );

    expect(screen.getByText('Só título')).toBeInTheDocument();

    Object.defineProperty(window, 'matchMedia', { configurable: true, writable: true, value: originalMatchMedia });
  });

  it('aplica hover mas nao cursor-pointer quando onRowClick ausente', () => {
    const { container } = render(
      <AppDataTable<Row>
        columns={columns}
        dataSource={[{ id: '1', name: 'Item A' }]}
        rowKey="id"
      />
    );

    const tr = container.querySelector('tr[class]');
    expect(tr?.className).not.toContain('cursor-pointer');
    expect(tr?.className).toContain('hover:bg-primary');
  });

  it('aplica hover e cursor-pointer quando onRowClick fornecido', async () => {
    const onClick = vi.fn();
    const user = userEvent.setup();

    const { container } = render(
      <AppDataTable<Row>
        columns={columns}
        dataSource={[{ id: '1', name: 'Item A' }]}
        rowKey="id"
        onRowClick={onClick}
      />
    );

    const tr = container.querySelector('tr[class]');
    expect(tr?.className).toContain('cursor-pointer');
    expect(tr?.className).toContain('hover:bg-primary');

    await user.click(tr!);
    expect(onClick).toHaveBeenCalledWith({ id: '1', name: 'Item A' });
  });
});

it('switches a shared table to cards when its panel narrows and restores the table when it widens', async () => {
  let resize: (entries: { contentRect: { width: number } }[]) => void = () => {};
  const disconnect = vi.fn();
  const originalObserver = globalThis.ResizeObserver;
  Object.defineProperty(globalThis, 'ResizeObserver', { value: class {
    constructor(callback: typeof resize) { resize = callback; }
    observe = vi.fn();
    disconnect = disconnect;
  } });
  const view = render(<AppDataTable columns={columns} dataSource={[{ id: '1', name: 'Painel' }]} rowKey="id" />);
  expect(screen.getByRole('table')).toBeInTheDocument();
  const { act } = await import('@testing-library/react');
  act(() => resize([{ contentRect: { width: 500 } }]));
  expect(screen.queryByRole('table')).not.toBeInTheDocument();
  expect(screen.getByText('Painel')).toBeVisible();
  act(() => resize([{ contentRect: { width: 1200 } }]));
  expect(screen.getByRole('table')).toBeInTheDocument();
  view.unmount();
  expect(disconnect).toHaveBeenCalled();
  Object.defineProperty(globalThis, 'ResizeObserver', { value: originalObserver });
});

describe('AppDataTable — ordenação client-side (sem onTableChange)', () => {
  type Valor = { id: string; nome: string; valor: number; data: string | null };
  const linhas: Valor[] = [
    { id: 'a', nome: 'Dez', valor: 10, data: '2026-03-10' },
    { id: 'b', nome: 'Nove', valor: 9, data: '2025-12-01' },
    { id: 'c', nome: 'Cem', valor: 100, data: null }
  ];
  const colunas: TableColumnsType<Valor> = [
    { key: 'nome', dataIndex: 'nome', title: 'Nome' },
    { key: 'valor', dataIndex: 'valor', title: 'Valor' },
    { key: 'data', dataIndex: 'data', title: 'Data' },
    { key: 'tamanho', title: 'Tamanho', sorter: (left, right) => left.nome.length - right.nome.length, render: (_v, row) => row.nome.length },
    { key: 'livre', title: 'Livre', render: (_v, row) => row.nome }
  ];

  function nomes() {
    return screen.getAllByRole('row').slice(1).map((row) => row.querySelector('td')?.textContent);
  }

  it('ordena números pelo valor numérico, não como texto, e volta à ordem original no terceiro clique', async () => {
    const user = userEvent.setup();
    render(<AppDataTable<Valor> columns={colunas} dataSource={linhas} rowKey="id" />);

    expect(nomes()).toEqual(['Dez', 'Nove', 'Cem']);
    await user.click(screen.getByText('Valor'));
    expect(nomes()).toEqual(['Nove', 'Dez', 'Cem']);
    await user.click(screen.getByText('Valor'));
    expect(nomes()).toEqual(['Cem', 'Dez', 'Nove']);
    await user.click(screen.getByText('Valor'));
    expect(nomes()).toEqual(['Dez', 'Nove', 'Cem']);
  });

  it('ordena datas ISO e mantém valores vazios no fim', async () => {
    const user = userEvent.setup();
    render(<AppDataTable<Valor> columns={colunas} dataSource={linhas} rowKey="id" />);

    await user.click(screen.getByText('Data'));
    expect(nomes()).toEqual(['Nove', 'Dez', 'Cem']);
    await user.click(screen.getByText('Data'));
    expect(nomes()).toEqual(['Dez', 'Nove', 'Cem']);
  });

  it('usa a função sorter da coluna', async () => {
    const user = userEvent.setup();
    render(<AppDataTable<Valor> columns={colunas} dataSource={linhas} rowKey="id" />);

    await user.click(screen.getByText('Tamanho'));
    expect(nomes()).toEqual(['Dez', 'Cem', 'Nove']);
  });

  it('não oferece ordenação em coluna sem dataIndex nem função sorter', () => {
    render(<AppDataTable<Valor> columns={colunas} dataSource={linhas} rowKey="id" />);

    expect(screen.getByText('Livre').closest('th')?.querySelector('button')).toBeNull();
    expect(screen.getByText('Valor').closest('th')?.querySelector('button')).not.toBeNull();
  });

  it('anuncia a ordenação no cabeçalho com aria-sort', async () => {
    const user = userEvent.setup();
    render(<AppDataTable<Valor> columns={colunas} dataSource={linhas} rowKey="id" />);

    const valor = screen.getByText('Valor').closest('th')!;
    const nome = screen.getByText('Nome').closest('th')!;
    expect(valor).toHaveAttribute('aria-sort', 'none');
    expect(screen.getByText('Livre').closest('th')).not.toHaveAttribute('aria-sort');

    await user.click(screen.getByText('Valor'));
    expect(valor).toHaveAttribute('aria-sort', 'ascending');
    expect(nome).toHaveAttribute('aria-sort', 'none');

    await user.click(screen.getByText('Valor'));
    expect(valor).toHaveAttribute('aria-sort', 'descending');

    await user.click(screen.getByText('Valor'));
    expect(valor).toHaveAttribute('aria-sort', 'none');
  });

  it('não reordena localmente quando a ordenação é do servidor (onTableChange)', async () => {
    const user = userEvent.setup();
    const onTableChange = vi.fn();
    render(<AppDataTable<Valor> columns={colunas} dataSource={linhas} rowKey="id" onTableChange={onTableChange} />);

    await user.click(screen.getByText('Valor'));
    expect(onTableChange).toHaveBeenCalled();
    expect(nomes()).toEqual(['Dez', 'Nove', 'Cem']);
  });
});

describe('AppDataTable — carregamento, vazio, teclado e mobile (UX-W-11/UX-W-18/PROD-05/PROD-11)', () => {
  function mockCompact(matches: boolean) {
    Object.defineProperty(window, 'matchMedia', {
      configurable: true,
      writable: true,
      value: vi.fn().mockReturnValue({ matches, addEventListener: vi.fn(), removeEventListener: vi.fn() }),
    });
  }
  const originalMatchMedia = window.matchMedia;
  afterEach(() => {
    Object.defineProperty(window, 'matchMedia', { configurable: true, writable: true, value: originalMatchMedia });
  });

  it('ao recarregar mantém as linhas e a paginação, com aria-busy', () => {
    render(
      <AppDataTable<Row>
        columns={columns}
        dataSource={[{ id: '1', name: 'Mantido' }]}
        rowKey="id"
        loading
        pagination={{ current: 1, pageSize: 20, total: 40 }}
      />
    );
    expect(screen.getByText('Mantido')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Próxima' })).toBeInTheDocument();
    expect(screen.getByTestId('data-table')).toHaveAttribute('aria-busy', 'true');
  });

  it('estado vazio com descrição, ícone e ação', async () => {
    const onClick = vi.fn();
    render(
      <AppDataTable<Row>
        columns={columns}
        dataSource={[]}
        rowKey="id"
        emptyMessage="Nenhuma pessoa cadastrada."
        emptyDescription="Cadastre quem paga e recebe as contas."
        emptyIcon="group"
        emptyAction={{ label: 'Nova pessoa', onClick }}
      />
    );
    const empty = screen.getByTestId('data-table-empty');
    expect(empty).toHaveTextContent('Cadastre quem paga e recebe as contas.');
    expect(empty).toHaveTextContent('group');
    await userEvent.click(screen.getByRole('button', { name: 'Nova pessoa' }));
    expect(onClick).toHaveBeenCalled();
  });

  it('coluna fixa à direita tem fundo próprio (conteúdo não passa por baixo)', () => {
    const { container } = render(
      <AppDataTable<Row>
        columns={[...columns, { key: 'acoes', title: 'Ações', fixed: 'right', render: () => 'x' }]}
        dataSource={[{ id: '1', name: 'A' }]}
        rowKey="id"
      />
    );
    const sticky = container.querySelector('td.sticky');
    expect(sticky?.className).not.toContain('bg-transparent');
    expect(sticky?.className).toContain('bg-surface-container-low');
  });

  it('linha clicável é focável e abre com Enter', async () => {
    const onRowClick = vi.fn();
    render(<AppDataTable<Row> columns={columns} dataSource={[{ id: '1', name: 'Linha' }]} rowKey="id" onRowClick={onRowClick} />);
    const row = screen.getByText('Linha').closest('tr')!;
    expect(row).toHaveAttribute('tabindex', '0');
    row.focus();
    await userEvent.keyboard('{Enter}');
    expect(onRowClick).toHaveBeenCalledWith({ id: '1', name: 'Linha' });
  });

  it('no mobile sem mobileRole o card também abre o detalhe', async () => {
    mockCompact(true);
    const onRowClick = vi.fn();
    render(<AppDataTable<Row> columns={columns} dataSource={[{ id: '1', name: 'Card' }]} rowKey="id" onRowClick={onRowClick} />);
    await userEvent.click(screen.getByText('Card'));
    expect(onRowClick).toHaveBeenCalled();
  });

  it('no mobile oferece "Ordenar por" e emite a ordenação', async () => {
    mockCompact(true);
    const onTableChange = vi.fn();
    render(
      <AppDataTable<Row>
        columns={[{ key: 'name', dataIndex: 'name', title: 'Nome', mobileRole: 'title' }]}
        dataSource={[{ id: '1', name: 'A' }]}
        rowKey="id"
        onTableChange={onTableChange}
      />
    );
    await userEvent.selectOptions(screen.getByLabelText('Ordenar por'), 'name:descend');
    expect(onTableChange).toHaveBeenLastCalledWith({}, {}, expect.objectContaining({ columnKey: 'name', order: 'descend' }));
  });

  it('no mobile troca a paginação por "Carregar mais" e acumula as páginas', async () => {
    mockCompact(true);
    const onChange = vi.fn();
    const cols: TableColumnsType<Row> = [{ key: 'name', dataIndex: 'name', title: 'Nome', mobileRole: 'title' }];
    const { rerender } = render(
      <AppDataTable<Row> columns={cols} dataSource={[{ id: '1', name: 'Primeiro' }]} rowKey="id" pagination={{ current: 1, pageSize: 1, total: 2, onChange }} />
    );
    expect(screen.queryByRole('button', { name: 'Próxima' })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /Carregar mais/ }));
    expect(onChange).toHaveBeenCalledWith(2, 1);
    rerender(
      <AppDataTable<Row> columns={cols} dataSource={[{ id: '2', name: 'Segundo' }]} rowKey="id" pagination={{ current: 2, pageSize: 1, total: 2, onChange }} />
    );
    expect(screen.getByText('Primeiro')).toBeInTheDocument();
    expect(screen.getByText('Segundo')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Carregar mais/ })).not.toBeInTheDocument();
    expect(screen.getByText('2 de 2')).toBeInTheDocument();
  });
  // R2-FE-01
  it('clique em ação da linha não dispara onRowClick (tabela)', async () => {
    const onRowClick = vi.fn();
    const onAction = vi.fn();
    render(
      <AppDataTable<Row>
        columns={[...columns, { key: 'actions', title: 'Ações', render: () => <button type="button" onClick={onAction}>Liquidar</button> }]}
        dataSource={[{ id: '1', name: 'Linha' }]}
        rowKey="id"
        onRowClick={onRowClick}
      />
    );
    await userEvent.click(screen.getByRole('button', { name: 'Liquidar' }));
    expect(onAction).toHaveBeenCalledTimes(1);
    expect(onRowClick).not.toHaveBeenCalled();
    await userEvent.click(screen.getByText('Linha'));
    expect(onRowClick).toHaveBeenCalledTimes(1);
  });

  it('clique em ação da linha não dispara onRowClick (cards)', async () => {
    mockCompact(true);
    const onRowClick = vi.fn();
    const onAction = vi.fn();
    render(
      <AppDataTable<Row>
        columns={[...columns, { key: 'actions', title: 'Ações', render: () => <button type="button" onClick={onAction}>Liquidar</button> }]}
        dataSource={[{ id: '1', name: 'Linha' }]}
        rowKey="id"
        onRowClick={onRowClick}
      />
    );
    await userEvent.click(screen.getByRole('button', { name: 'Liquidar' }));
    expect(onAction).toHaveBeenCalledTimes(1);
    expect(onRowClick).not.toHaveBeenCalled();
  });

  // R2-FE-04
  it('ordenação controlada: mostra a seta em vigor e a mantém ao paginar', async () => {
    const onTableChange = vi.fn();
    render(
      <AppDataTable<Row>
        columns={columns}
        dataSource={[{ id: '1', name: 'A' }]}
        rowKey="id"
        sort={{ field: 'name', order: 'descend' }}
        onTableChange={onTableChange}
        pagination={{ current: 1, pageSize: 1, total: 3 }}
      />
    );
    expect(screen.getByRole('columnheader', { name: /Nome/ })).toHaveAttribute('aria-sort', 'descending');
    await userEvent.click(screen.getByRole('button', { name: 'Próxima' }));
    expect(onTableChange).toHaveBeenLastCalledWith(
      expect.objectContaining({ current: 2 }),
      {},
      expect.objectContaining({ field: 'name', order: 'descend' })
    );
  });

  it('ordenação controlada: sem ordenação nos filtros a seta apaga', () => {
    const { rerender } = render(
      <AppDataTable<Row> columns={columns} dataSource={[{ id: '1', name: 'A' }]} rowKey="id" sort={{ field: 'name', order: 'ascend' }} onTableChange={vi.fn()} />
    );
    expect(screen.getByRole('columnheader', { name: /Nome/ })).toHaveAttribute('aria-sort', 'ascending');
    rerender(
      <AppDataTable<Row> columns={columns} dataSource={[{ id: '1', name: 'A' }]} rowKey="id" sort={{}} onTableChange={vi.fn()} />
    );
    expect(screen.getByRole('columnheader', { name: /Nome/ })).toHaveAttribute('aria-sort', 'none');
  });

  // R2-FE-05
  it('"Carregar mais": ao montar numa página adiante volta para a primeira', async () => {
    mockCompact(true);
    const onChange = vi.fn();
    const onTableChange = vi.fn();
    const cols: TableColumnsType<Row> = [{ key: 'name', dataIndex: 'name', title: 'Nome', mobileRole: 'title' }];
    render(
      <AppDataTable<Row> columns={cols} dataSource={[{ id: '3', name: 'Terceiro' }]} rowKey="id" onTableChange={onTableChange} pagination={{ current: 3, pageSize: 1, total: 3, onChange }} />
    );
    await waitFor(() => expect(onChange).toHaveBeenCalledWith(1, 1));
    expect(onTableChange).toHaveBeenCalledWith(expect.objectContaining({ current: 1 }), {}, expect.anything());
  });

  it('"Carregar mais": quando a página atual é rebuscada, descarta as anteriores e volta à primeira', async () => {
    mockCompact(true);
    const onChange = vi.fn();
    const cols: TableColumnsType<Row> = [{ key: 'name', dataIndex: 'name', title: 'Nome', mobileRole: 'title' }];
    const { rerender } = render(
      <AppDataTable<Row> columns={cols} dataSource={[{ id: '1', name: 'Primeiro' }]} rowKey="id" pagination={{ current: 1, pageSize: 1, total: 2, onChange }} />
    );
    rerender(
      <AppDataTable<Row> columns={cols} dataSource={[{ id: '2', name: 'Segundo' }]} rowKey="id" pagination={{ current: 2, pageSize: 1, total: 2, onChange }} />
    );
    expect(screen.getByText('Primeiro')).toBeInTheDocument();
    expect(onChange).not.toHaveBeenCalled();
    // Invalidação: a página 2 chega de novo (outro array), as anteriores ficaram velhas.
    rerender(
      <AppDataTable<Row> columns={cols} dataSource={[{ id: '2', name: 'Segundo' }]} rowKey="id" pagination={{ current: 2, pageSize: 1, total: 2, onChange }} />
    );
    await waitFor(() => expect(onChange).toHaveBeenCalledWith(1, 1));
  });

  it('renders the flat mobile list (with and without groups) when mobileList is given', async () => {
    const originalMatchMedia = window.matchMedia;
    Object.defineProperty(window, 'matchMedia', {
      configurable: true,
      writable: true,
      value: vi.fn().mockReturnValue({ matches: true, addEventListener: vi.fn(), removeEventListener: vi.fn() })
    });
    const onRowClick = vi.fn();
    const data = [{ id: '1', name: 'Alpha' }, { id: '2', name: 'Beta' }];
    const { unmount } = render(
      <AppDataTable<Row>
        columns={columns}
        dataSource={data}
        rowKey="id"
        onRowClick={onRowClick}
        mobileList={{ renderItem: (r) => <span>item {r.name}</span> }}
      />
    );
    expect(screen.getAllByRole('listitem')).toHaveLength(2);
    await userEvent.click(screen.getByText('item Beta'));
    expect(onRowClick).toHaveBeenCalledWith(data[1]);
    unmount();

    render(
      <AppDataTable<Row>
        columns={columns}
        dataSource={data}
        rowKey="id"
        mobileList={{ groupBy: (r) => r.name[0], renderItem: (r) => <span>{r.name}</span> }}
      />
    );
    expect(screen.getByRole('region', { name: 'A' })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'B' })).toBeInTheDocument();

    Object.defineProperty(window, 'matchMedia', { configurable: true, writable: true, value: originalMatchMedia });
  });
});
