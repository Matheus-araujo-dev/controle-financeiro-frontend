import { render, screen, fireEvent, act } from '@testing-library/react';
import { EXPANDED_STORAGE_KEY, FilterCard, FilterField, FilterInputWrapper, filterInputClass, filterSelectClass } from './FilterCard';

type Listener = () => void;
let compactMatches = false;
let listeners: Listener[] = [];
const originalMatchMedia = window.matchMedia;

function setCompact(value: boolean) {
  compactMatches = value;
  act(() => listeners.forEach((listener) => listener()));
}

beforeEach(() => {
  compactMatches = false;
  listeners = [];
  window.matchMedia = ((query: string) => ({
    get matches() { return query === '(max-width: 1023px)' ? compactMatches : false; },
    media: query,
    onchange: null,
    addListener: () => {},
    removeListener: () => {},
    addEventListener: (_: string, listener: Listener) => { listeners.push(listener); },
    removeEventListener: (_: string, listener: Listener) => { listeners = listeners.filter((l) => l !== listener); },
    dispatchEvent: () => false
  })) as unknown as typeof window.matchMedia;
});

afterEach(() => {
  window.matchMedia = originalMatchMedia;
});

function renderMobile(ui: React.ReactElement) {
  compactMatches = true;
  return render(ui);
}

describe('FilterCard', () => {
  it('no desktop monta os filtros uma única vez, sem botão de sheet (BUG-37)', () => {
    render(<FilterCard><input aria-label="Busca" /></FilterCard>);
    expect(screen.getAllByLabelText('Busca')).toHaveLength(1);
    expect(screen.queryByRole('button', { name: /Filtros/ })).not.toBeInTheDocument();
  });

  it('no mobile só monta os filtros com o sheet aberto (BUG-37)', () => {
    renderMobile(<FilterCard><input aria-label="Busca" /></FilterCard>);
    expect(screen.queryByLabelText('Busca')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Filtros/ }));
    expect(screen.getAllByLabelText('Busca')).toHaveLength(1);
  });

  it('fecha o sheet ao passar para o layout desktop', () => {
    renderMobile(<FilterCard><input aria-label="Busca" /></FilterCard>);
    fireEvent.click(screen.getByRole('button', { name: /Filtros/ }));
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    setCompact(false);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getAllByLabelText('Busca')).toHaveLength(1);
    setCompact(true);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('mostra a contagem de filtros ativos no botão do mobile', () => {
    renderMobile(<FilterCard activeCount={2}><span>Filtro</span></FilterCard>);
    expect(screen.getByRole('button', { name: 'Filtros (2 ativos)' })).toHaveTextContent('2');
  });

  it('fecha o sheet com Esc, X, fundo e "Aplicar filtros"', () => {
    renderMobile(<FilterCard><div>Content</div></FilterCard>);
    const abrir = () => fireEvent.click(screen.getByRole('button', { name: /Filtros/ }));
    abrir();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    abrir();
    fireEvent.click(screen.getByRole('button', { name: 'Fechar filtros' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    abrir();
    fireEvent.click(document.querySelector('.absolute.inset-0.bg-black\\/60') as HTMLElement);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    abrir();
    fireEvent.click(screen.getByRole('button', { name: 'Aplicar filtros' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('limpa pelo sheet e pelo atalho do mobile', () => {
    const onClear = vi.fn();
    renderMobile(<FilterCard onClear={onClear}><div>Content</div></FilterCard>);
    fireEvent.click(screen.getByRole('button', { name: 'Limpar' }));
    fireEvent.click(screen.getByRole('button', { name: /Filtros/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Limpar filtros' }));
    expect(onClear).toHaveBeenCalledTimes(2);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('limpa pelo card do desktop e aplica className', () => {
    const onClear = vi.fn();
    const { container } = render(<FilterCard onClear={onClear} className="custom-class"><div>Content</div></FilterCard>);
    expect(container.querySelector('.custom-class')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Limpar filtros' }));
    expect(onClear).toHaveBeenCalledOnce();
  });
});

describe('FilterField', () => {
  it('renders label and children', () => {
    render(<FilterField label="Período"><input placeholder="data" /></FilterField>);
    expect(screen.getByText('Período')).toBeInTheDocument();
    expect(screen.getByPlaceholderText('data')).toBeInTheDocument();
  });

  it('não cria um <label> órfão (o controle traz o próprio aria-label)', () => {
    const { container } = render(<FilterField label="Período"><input aria-label="Período" placeholder="data" /></FilterField>);
    expect(container.querySelector('label')).toBeNull();
    expect(screen.getByLabelText('Período')).toBe(screen.getByPlaceholderText('data'));
  });
});

describe('FilterInputWrapper', () => {
  it('renders children without icon', () => {
    render(<FilterInputWrapper><input placeholder="texto" /></FilterInputWrapper>);
    expect(screen.getByPlaceholderText('texto')).toBeInTheDocument();
  });

  it('renders icon when provided', () => {
    render(<FilterInputWrapper icon={<span>icon</span>}><input /></FilterInputWrapper>);
    expect(screen.getByText('icon')).toBeInTheDocument();
  });
});

describe('FilterCard com busca principal e chips (PROD-05/UX-W-14)', () => {
  it('no desktop mantém a busca visível e recolhe os demais filtros em "Mais filtros"', () => {
    render(
      <FilterCard primary={<input aria-label="Busca" />} activeCount={2}>
        <input aria-label="Status" />
      </FilterCard>
    );
    expect(screen.getByLabelText('Busca')).toBeInTheDocument();
    expect(screen.queryByLabelText('Status')).not.toBeInTheDocument();
    const toggle = screen.getByRole('button', { name: /mais filtros/i });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(toggle).toHaveTextContent('2');
    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByLabelText('Status')).toBeInTheDocument();
  });

  it('lembra a preferência de "Mais filtros" aberto', () => {
    localStorage.removeItem(EXPANDED_STORAGE_KEY);
    const { unmount } = render(
      <FilterCard primary={<input aria-label="Busca" />}><input aria-label="Status" /></FilterCard>
    );
    fireEvent.click(screen.getByRole('button', { name: /mais filtros/i }));
    unmount();
    render(<FilterCard primary={<input aria-label="Busca" />}><input aria-label="Status" /></FilterCard>);
    expect(screen.getByLabelText('Status')).toBeInTheDocument();
    localStorage.removeItem(EXPANDED_STORAGE_KEY);
  });

  it('no celular a busca fica fora do sheet', () => {
    renderMobile(
      <FilterCard primary={<input aria-label="Busca" />}>
        <input aria-label="Status" />
      </FilterCard>
    );
    expect(screen.getByLabelText('Busca')).toBeInTheDocument();
    expect(screen.queryByLabelText('Status')).not.toBeInTheDocument();
  });

  it('mostra chips dos filtros ativos com botão de remover', () => {
    const onRemove = vi.fn();
    render(
      <FilterCard chips={[{ key: 'status', label: 'Status: Pago', onRemove }]}>
        <input aria-label="Status" />
      </FilterCard>
    );
    expect(screen.getByText('Status: Pago')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Remover filtro Status: Pago' }));
    expect(onRemove).toHaveBeenCalledTimes(1);
  });

  it('mostra os chips também no celular', () => {
    renderMobile(
      <FilterCard chips={[{ key: 'status', label: 'Status: Pago', onRemove: vi.fn() }]}>
        <input aria-label="Status" />
      </FilterCard>
    );
    expect(screen.getByRole('button', { name: 'Remover filtro Status: Pago' })).toBeInTheDocument();
  });
});
