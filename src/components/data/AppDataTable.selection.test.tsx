import { useState } from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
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

    function segurar(el: HTMLElement) {
      fireEvent.pointerDown(el, { clientX: 5, clientY: 5, pointerType: 'touch' });
      act(() => { vi.advanceTimersByTime(460); });
      fireEvent.pointerUp(el);
      fireEvent.click(el);
    }

    it('sem caixas: toque longo entra no modo de seleção, toque alterna, Cancelar sai', () => {
      vi.useFakeTimers();
      const onRowClick = vi.fn();
      render(<Harness onRowClick={onRowClick} />);
      expect(screen.queryByRole('table')).not.toBeInTheDocument();
      expect(screen.queryByRole('checkbox')).not.toBeInTheDocument();

      const card = (nome: string) => screen.getByText(nome).closest('article') as HTMLElement;

      fireEvent.click(card('Alpha'));
      expect(onRowClick).toHaveBeenCalledTimes(1);

      segurar(card('Alpha'));
      expect(screen.getByTestId('selecionadas')).toHaveTextContent('1');
      // No modo de seleção os cards ficam sem a faixa de ações.
      expect(screen.queryByRole('button', { name: 'Abrir' })).toBeNull();
      expect(onRowClick).toHaveBeenCalledTimes(1);
      expect(screen.getByText('1 selecionado')).toBeInTheDocument();
      expect(card('Alpha')).toHaveAttribute('data-selected', 'true');

      fireEvent.click(card('Beta'));
      expect(screen.getByTestId('selecionadas')).toHaveTextContent('1,2');
      expect(onRowClick).toHaveBeenCalledTimes(1);

      fireEvent.click(card('Gama'));
      expect(screen.getByTestId('selecionadas')).toHaveTextContent('1,2');

      fireEvent.click(card('Beta'));
      fireEvent.click(card('Alpha'));
      expect(screen.getByTestId('selecionadas')).toBeEmptyDOMElement();
      expect(screen.queryByTestId('selection-context-bar')).not.toBeInTheDocument();

      segurar(card('Beta'));
      fireEvent.click(screen.getByRole('button', { name: 'Selecionar todos' }));
      expect(screen.getByTestId('selecionadas')).toHaveTextContent('1,2');
      fireEvent.click(screen.getByRole('button', { name: 'Cancelar seleção' }));
      expect(screen.getByTestId('selecionadas')).toBeEmptyDOMElement();
      vi.useRealTimers();
    });

    it('teclado/leitor de tela: botão "Selecionar …" no card', async () => {
      render(<Harness />);
      await userEvent.click(screen.getByRole('button', { name: 'Selecionar Beta' }));
      expect(screen.getByTestId('selecionadas')).toHaveTextContent('2');
      expect(screen.queryByRole('button', { name: 'Selecionar Gama' })).not.toBeInTheDocument();
    });

    it('agrupa por dia com cabeçalho fixo e marca dia vencido', () => {
      type R = { id: string; name: string; data: string; vencida?: boolean };
      const data: R[] = [
        { id: '1', name: 'Luz', data: '2020-01-03', vencida: true },
        { id: '2', name: 'Água', data: '2020-01-03' },
        { id: '3', name: 'Net', data: '2099-02-05' }
      ];
      render(
        <AppDataTable<R>
          columns={[{ key: 'name', dataIndex: 'name', title: 'Nome' }]}
          dataSource={data}
          rowKey="id"
          renderMobileCard={(r, ctx) => <span>{r.name}{ctx.showDate ? ' (data)' : ''}</span>}
          mobileDayGroups={{ getDate: (r) => r.data, enabled: true, isOverdue: (r) => Boolean(r.vencida) }}
        />
      );
      const grupos = screen.getAllByTestId('mobile-day-group');
      expect(grupos).toHaveLength(2);
      expect(grupos[0]).toHaveAccessibleName('SEX, 03 JAN 2020');
      expect(grupos[0].querySelector('h3')).toHaveClass('text-error');
      expect(grupos[1].querySelector('h3')).not.toHaveClass('text-error');
      expect(screen.getByText('Luz')).toBeInTheDocument();
    });

    it('sem agrupar (outra ordenação) o card recebe showDate', () => {
      render(
        <AppDataTable<Row>
          columns={columns}
          dataSource={rows}
          rowKey="id"
          renderMobileCard={(r, ctx) => <span>{r.name}{ctx.showDate ? ' (data)' : ''}</span>}
          mobileDayGroups={{ getDate: () => '2026-01-01', enabled: false }}
        />
      );
      expect(screen.queryByTestId('mobile-day-group')).not.toBeInTheDocument();
      expect(screen.getByText('Alpha (data)')).toBeInTheDocument();
    });
  });
});
