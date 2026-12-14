import { useState } from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AppDataTable, type TableColumnsType } from './AppDataTable';

type Row = { id: string; name: string; locked?: boolean };

const columns: TableColumnsType<Row> = [
  { key: 'name', dataIndex: 'name', title: 'Nome', mobileRole: 'title' },
  { key: 'actions', title: 'Ações', render: () => <button type="button">Abrir</button> }
];
const rows: Row[] = [
  { id: '1', name: 'Alpha' },
  { id: '2', name: 'Beta' },
  { id: '3', name: 'Gama', locked: true }
];

function Harness({ onRowClick, initial = [] }: { onRowClick?: (row: Row) => void; initial?: string[] }) {
  const [selected, setSelected] = useState<Set<string>>(new Set(initial));
  return (
    <>
      <output data-testid="selecionadas">{[...selected].sort().join(',')}</output>
      <AppDataTable<Row>
        columns={columns}
        dataSource={rows}
        rowKey="id"
        onRowClick={onRowClick}
        selection={{
          selectedKeys: selected,
          onChange: (keys) => setSelected(keys),
          isSelectable: (row) => !row.locked,
          getLabel: (row) => row.name
        }}
      />
    </>
  );
}

function useCompactViewport() {
  const original = window.matchMedia;
  beforeEach(() => {
    Object.defineProperty(window, 'matchMedia', {
      configurable: true,
      writable: true,
      value: vi.fn().mockReturnValue({ matches: true, addEventListener: vi.fn(), removeEventListener: vi.fn() })
    });
  });
  afterEach(() => {
    Object.defineProperty(window, 'matchMedia', { configurable: true, writable: true, value: original });
  });
}

describe('AppDataTable — seleção de linhas (S3)', () => {
  it('seleciona linha a linha sem disparar o clique da linha; linha não selecionável fica sem caixa', async () => {
    const onRowClick = vi.fn();
    render(<Harness onRowClick={onRowClick} />);

    await userEvent.click(screen.getByRole('checkbox', { name: 'Selecionar Beta' }));

    expect(screen.getByTestId('selecionadas')).toHaveTextContent('2');
    expect(onRowClick).not.toHaveBeenCalled();
    expect(screen.queryByRole('checkbox', { name: 'Selecionar Gama' })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('checkbox', { name: 'Selecionar Beta' }));
    expect(screen.getByTestId('selecionadas')).toBeEmptyDOMElement();
  });

  it('"selecionar todas" marca só as selecionáveis da página, fica indeterminada na seleção parcial e preserva outras páginas', async () => {
    render(<Harness initial={['de-outra-pagina', '1']} />);
    const todas = screen.getByRole<HTMLInputElement>('checkbox', { name: 'Selecionar todas as linhas desta página' });
    expect(todas.indeterminate).toBe(true);

    await userEvent.click(todas);
    expect(screen.getByTestId('selecionadas')).toHaveTextContent('1,2,de-outra-pagina');
    expect(todas).toBeChecked();
    expect(todas.indeterminate).toBe(false);

    await userEvent.click(todas);
    expect(screen.getByTestId('selecionadas')).toHaveTextContent('de-outra-pagina');
  });

  describe('em cards (celular)', () => {
    useCompactViewport();

    it('cada card tem a sua caixa e há "Selecionar todas"', async () => {
      const onRowClick = vi.fn();
      render(<Harness onRowClick={onRowClick} />);
      expect(screen.queryByRole('table')).not.toBeInTheDocument();

      await userEvent.click(screen.getByRole('checkbox', { name: 'Selecionar Alpha' }));
      expect(screen.getByTestId('selecionadas')).toHaveTextContent('1');
      expect(onRowClick).not.toHaveBeenCalled();

      await userEvent.click(screen.getByRole('checkbox', { name: 'Selecionar todas as linhas desta página' }));
      expect(screen.getByTestId('selecionadas')).toHaveTextContent('1,2');
      expect(screen.getByText('Selecionar todas (2)')).toBeInTheDocument();
    });
  });
});
