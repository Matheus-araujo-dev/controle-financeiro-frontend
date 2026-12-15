import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ComboBox } from './ComboBox';

const OPTIONS = [
  { label: 'Alimentação', value: 'alim' },
  { label: 'Transporte', value: 'trans' },
  { label: 'Moradia', value: 'mora', disabled: true },
  { label: 'Lazer', value: 'lazer' },
];

describe('ComboBox', () => {
  it('renders placeholder and opens on focus', async () => {
    const user = userEvent.setup();
    render(<ComboBox options={OPTIONS} placeholder="Selecione..." onChange={vi.fn()} />);

    const input = screen.getByRole('combobox');
    expect(input).toHaveAttribute('placeholder', 'Selecione...');
    expect(input).toHaveAttribute('aria-expanded', 'false');

    await user.click(input);
    expect(input).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByText('Alimentação')).toBeInTheDocument();
  });

  it('selects an option by clicking', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<ComboBox options={OPTIONS} onChange={onChange} />);

    await user.click(screen.getByRole('combobox'));
    await user.click(screen.getByRole('option', { name: 'Alimentação' }));

    expect(onChange).toHaveBeenCalledWith('alim');
  });

  it('filters options when typing', async () => {
    const user = userEvent.setup();
    render(<ComboBox options={OPTIONS} onChange={vi.fn()} />);

    await user.click(screen.getByRole('combobox'));
    await user.type(screen.getByRole('combobox'), 'trans');

    expect(screen.getByText('Transporte')).toBeInTheDocument();
    expect(screen.queryByText('Alimentação')).not.toBeInTheDocument();
  });

  it('ArrowDown opens dropdown and highlights first enabled option', async () => {
    const user = userEvent.setup();
    render(<ComboBox options={OPTIONS} onChange={vi.fn()} />);

    const input = screen.getByRole('combobox');
    await user.click(input);
    // Close first so we can test ArrowDown-opens behavior
    await user.keyboard('{Escape}');
    expect(input).toHaveAttribute('aria-expanded', 'false');

    await user.keyboard('{ArrowDown}');
    expect(input).toHaveAttribute('aria-expanded', 'true');
  });

  it('navigates options with ArrowDown/ArrowUp and selects with Enter', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<ComboBox options={OPTIONS} onChange={onChange} />);

    const input = screen.getByRole('combobox');
    await user.click(input);

    // ArrowDown → highlight index 0 (Alimentação)
    await user.keyboard('{ArrowDown}');
    // ArrowDown → highlight index 1 (Transporte)
    await user.keyboard('{ArrowDown}');
    // ArrowDown skips disabled Moradia → highlight index 3 (Lazer)
    await user.keyboard('{ArrowDown}');
    await user.keyboard('{Enter}');

    expect(onChange).toHaveBeenCalledWith('lazer');
  });

  it('ArrowUp wraps from top to last enabled option', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<ComboBox options={OPTIONS} onChange={onChange} />);

    const input = screen.getByRole('combobox');
    await user.click(input);

    // ArrowUp from -1 wraps to last enabled item
    await user.keyboard('{ArrowUp}');
    await user.keyboard('{Enter}');

    expect(onChange).toHaveBeenCalledWith('lazer');
  });

  it('Enter with no highlight selects first enabled option', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<ComboBox options={OPTIONS} onChange={onChange} />);

    await user.click(screen.getByRole('combobox'));
    await user.keyboard('{Enter}');

    expect(onChange).toHaveBeenCalledWith('alim');
  });

  it('Escape closes the dropdown', async () => {
    const user = userEvent.setup();
    render(<ComboBox options={OPTIONS} onChange={vi.fn()} />);

    const input = screen.getByRole('combobox');
    await user.click(input);
    expect(input).toHaveAttribute('aria-expanded', 'true');

    await user.keyboard('{Escape}');
    expect(input).toHaveAttribute('aria-expanded', 'false');
  });

  it('Tab closes the dropdown', async () => {
    const user = userEvent.setup();
    render(<ComboBox options={OPTIONS} onChange={vi.fn()} />);

    const input = screen.getByRole('combobox');
    await user.click(input);
    expect(input).toHaveAttribute('aria-expanded', 'true');

    await user.keyboard('{Tab}');
    expect(input).toHaveAttribute('aria-expanded', 'false');
  });

  it('does not call onChange for disabled options', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<ComboBox options={OPTIONS} onChange={onChange} />);

    await user.click(screen.getByRole('combobox'));
    const disabledBtn = screen.getByRole('option', { name: 'Moradia' });
    await user.click(disabledBtn);

    expect(onChange).not.toHaveBeenCalled();
  });

  it('shows "Nenhuma opção disponível" when no options match filter', async () => {
    const user = userEvent.setup();
    render(<ComboBox options={OPTIONS} onChange={vi.fn()} />);

    await user.click(screen.getByRole('combobox'));
    await user.type(screen.getByRole('combobox'), 'xyzxyz');

    expect(screen.getByText('Nenhuma opção disponível')).toBeInTheDocument();
  });

  it('renders selected value as input text', () => {
    render(<ComboBox options={OPTIONS} value="trans" onChange={vi.fn()} />);
    expect(screen.getByRole('combobox')).toHaveValue('Transporte');
  });

  it('calls onAddNew when add button is clicked', async () => {
    const user = userEvent.setup();
    const onAddNew = vi.fn();
    render(<ComboBox options={OPTIONS} onChange={vi.fn()} onAddNew={onAddNew} addNewLabel="Nova categoria" />);

    await user.click(screen.getByRole('button', { name: 'Nova categoria' }));
    expect(onAddNew).toHaveBeenCalled();
  });

  it('shows add-new inside dropdown and closes on click', async () => {
    const user = userEvent.setup();
    const onAddNew = vi.fn();
    render(<ComboBox options={OPTIONS} onChange={vi.fn()} onAddNew={onAddNew} addNewLabel="Novo item" />);

    const input = screen.getByRole('combobox');
    await user.click(input);

    const addBtns = screen.getAllByRole('button', { name: /Novo item/i });
    await user.click(addBtns[addBtns.length - 1]);

    expect(onAddNew).toHaveBeenCalled();
    expect(input).toHaveAttribute('aria-expanded', 'false');
  });

  it('renders legacy <option> children', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();

    render(
      <ComboBox onChange={onChange}>
        <option value="">Selecione...</option>
        <option value="a">Alpha</option>
        <option value="b">Beta</option>
      </ComboBox>
    );

    await user.click(screen.getByRole('combobox'));
    await user.click(screen.getByRole('option', { name: 'Beta' }));

    expect(onChange).toHaveBeenCalledWith('b');
  });

  it('does not open dropdown when disabled', async () => {
    const user = userEvent.setup();
    render(<ComboBox options={OPTIONS} onChange={vi.fn()} disabled />);

    const input = screen.getByRole('combobox');
    await user.click(input);
    expect(input).toHaveAttribute('aria-expanded', 'false');
  });

  it('closes dropdown on outside click and restores selected label', async () => {
    const user = userEvent.setup();
    render(
      <div>
        <ComboBox options={OPTIONS} value="alim" onChange={vi.fn()} />
        <button type="button">Fora</button>
      </div>
    );

    const input = screen.getByRole('combobox');
    await user.click(input);
    expect(input).toHaveAttribute('aria-expanded', 'true');

    await user.click(screen.getByRole('button', { name: 'Fora' }));
    expect(input).toHaveAttribute('aria-expanded', 'false');
    expect(input).toHaveValue('Alimentação');
  });

  it('mostra o complemento (código) à parte do nome escolhido, sem entrar no texto do campo', () => {
    render(
      <ComboBox
        aria-label="Conta"
        value="vet"
        options={[{ value: 'vet', label: '2.09.02 - Veterinário', displayText: 'Veterinário', displayHint: '2.09.02' }]}
      />
    );
    expect(screen.getByRole('combobox')).toHaveValue('Veterinário');
    expect(screen.getByText('2.09.02')).toBeInTheDocument();
  });

  describe('UX-W-12', () => {
    it('busca ignora acentos e maiúsculas', async () => {
      const user = userEvent.setup();
      render(<ComboBox options={[{ label: 'Crédito', value: 'c' }, { label: 'Débito', value: 'd' }]} onChange={vi.fn()} />);
      await user.click(screen.getByRole('combobox'));
      await user.type(screen.getByRole('combobox'), 'CREDITO');
      expect(screen.getByRole('option', { name: 'Crédito' })).toBeInTheDocument();
      expect(screen.queryByRole('option', { name: 'Débito' })).not.toBeInTheDocument();
    });

    it('lista com role listbox ligada ao campo por aria-controls e aria-activedescendant', async () => {
      const user = userEvent.setup();
      render(<ComboBox aria-label="Categoria" options={OPTIONS} value="trans" onChange={vi.fn()} />);
      const input = screen.getByRole('combobox');
      await user.click(input);
      const listbox = screen.getByRole('listbox');
      expect(input).toHaveAttribute('aria-controls', listbox.id);
      expect(within(listbox).getByRole('option', { name: 'Transporte' })).toHaveAttribute('aria-selected', 'true');
      await user.keyboard('{ArrowDown}');
      const highlighted = within(listbox).getByRole('option', { name: 'Alimentação' });
      expect(input).toHaveAttribute('aria-activedescendant', highlighted.id);
    });

    it('clearable mostra botão para limpar a seleção', async () => {
      const user = userEvent.setup();
      const onChange = vi.fn();
      render(<ComboBox aria-label="Cartão" clearable options={OPTIONS} value="trans" onChange={onChange} />);
      await user.click(screen.getByRole('button', { name: 'Limpar Cartão' }));
      expect(onChange).toHaveBeenCalledWith('');
    });

    it('clearable: apagar o texto e sair do campo volta para "nenhum"', async () => {
      const user = userEvent.setup();
      const onChange = vi.fn();
      render(<div><ComboBox clearable options={OPTIONS} value="trans" onChange={onChange} /><button type="button">Fora</button></div>);
      const input = screen.getByRole('combobox');
      await user.click(input);
      await user.type(input, 'x');
      await user.clear(input);
      await user.click(screen.getByRole('button', { name: 'Fora' }));
      expect(onChange).toHaveBeenCalledWith('');
    });

    it('abrir e fechar sem digitar não limpa a seleção', async () => {
      const user = userEvent.setup();
      const onChange = vi.fn();
      render(<div><ComboBox clearable options={OPTIONS} value="trans" onChange={onChange} /><button type="button">Fora</button></div>);
      await user.click(screen.getByRole('combobox'));
      await user.click(screen.getByRole('button', { name: 'Fora' }));
      expect(onChange).not.toHaveBeenCalled();
    });

    it('sem valor não mostra o botão de limpar', () => {
      render(<ComboBox aria-label="Cartão" clearable options={OPTIONS} value="" onChange={vi.fn()} />);
      expect(screen.queryByRole('button', { name: 'Limpar Cartão' })).not.toBeInTheDocument();
    });

    it('Tab chama onBlur uma única vez', async () => {
      const user = userEvent.setup();
      const onBlur = vi.fn();
      render(<div><ComboBox options={OPTIONS} onChange={vi.fn()} onBlur={onBlur} /><input aria-label="próximo" /></div>);
      await user.click(screen.getByRole('combobox'));
      await user.keyboard('{Tab}');
      expect(onBlur).toHaveBeenCalledTimes(1);
    });
  });

  describe('PROD-10: no celular a lista abre em sheet', () => {
    const original = window.matchMedia;
    beforeEach(() => {
      window.matchMedia = ((query: string) => ({
        matches: true, media: query, onchange: null,
        addListener: () => {}, removeListener: () => {}, addEventListener: () => {}, removeEventListener: () => {}, dispatchEvent: () => false,
      })) as unknown as typeof window.matchMedia;
    });
    afterEach(() => { window.matchMedia = original; });

    it('campo não abre teclado; toque abre o sheet com opções de 48 px', async () => {
      const user = userEvent.setup();
      const onChange = vi.fn();
      render(<ComboBox aria-label="Categoria" options={OPTIONS} onChange={onChange} />);
      const input = screen.getByRole('combobox');
      expect(input).toHaveAttribute('readonly');
      await user.click(input);
      const dialog = screen.getByRole('dialog', { name: 'Categoria' });
      const option = within(dialog).getByRole('option', { name: 'Lazer' });
      expect(option.className).toContain('min-h-12');
      await user.click(option);
      expect(onChange).toHaveBeenCalledWith('lazer');
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });

    it('acompanha a área visível: com o teclado aberto o sheet fica acima dele', async () => {
      const originalVv = window.visualViewport;
      const vv = Object.assign(new EventTarget(), { offsetTop: 0, height: 800 });
      Object.defineProperty(window, 'visualViewport', { value: vv, configurable: true });
      try {
        const user = userEvent.setup();
        render(<ComboBox aria-label="Categoria" options={OPTIONS} onChange={vi.fn()} />);
        await user.click(screen.getByRole('combobox'));
        const dialog = screen.getByRole('dialog', { name: 'Categoria' });
        expect(dialog.style.height).toBe('800px');
        act(() => {
          vv.height = 420;
          vv.dispatchEvent(new Event('resize'));
        });
        expect(dialog.style.height).toBe('420px');
        expect(dialog.style.top).toBe('0px');
      } finally {
        Object.defineProperty(window, 'visualViewport', { value: originalVv, configurable: true });
      }
    });

    it('Escape e "Fechar lista" fecham o sheet', async () => {
      const user = userEvent.setup();
      render(<ComboBox aria-label="Categoria" options={OPTIONS} onChange={vi.fn()} />);
      await user.click(screen.getByRole('combobox'));
      await user.keyboard('{Escape}');
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      await user.click(screen.getByRole('combobox'));
      await user.click(screen.getByRole('button', { name: 'Fechar lista' }));
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
  });

  describe('pessoa avulsa', () => {
    const PESSOAS = [
      { label: 'Ana', value: 'ana' },
      { label: 'Padaria · avulsa', value: 'pad', displayText: 'Padaria', searchOnly: true }
    ];

    it('esconde opção searchOnly sem busca e mostra ao digitar', async () => {
      const user = userEvent.setup();
      render(<ComboBox options={PESSOAS} onChange={vi.fn()} />);
      const input = screen.getByRole('combobox');
      await user.click(input);
      expect(screen.queryByRole('option', { name: 'Padaria · avulsa' })).not.toBeInTheDocument();
      await user.type(input, 'pad');
      expect(screen.getByRole('option', { name: 'Padaria · avulsa' })).toBeInTheDocument();
    });

    it('oferece usar o texto digitado como avulsa quando não há nome igual', async () => {
      const user = userEvent.setup();
      const onCreate = vi.fn();
      render(
        <ComboBox
          options={PESSOAS}
          onChange={vi.fn()}
          onCreateFromSearch={onCreate}
          createFromSearchLabel={(t) => `Usar "${t}" como pessoa avulsa`}
        />
      );
      await user.type(screen.getByRole('combobox'), 'Mercadinho');
      await user.click(screen.getByText('Usar "Mercadinho" como pessoa avulsa'));
      expect(onCreate).toHaveBeenCalledWith('Mercadinho');
    });
  });
});
