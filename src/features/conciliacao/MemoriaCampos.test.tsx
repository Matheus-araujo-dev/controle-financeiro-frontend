import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoriaCampos } from './RevisaoFaturaCampos';
import { camposMemoria } from './conciliacao-fatura-form';

describe('MemoriaCampos', () => {
  it('mostra o resumo e alterna campos como chips', async () => {
    const onChange = vi.fn();
    render(<MemoriaCampos value={[...camposMemoria]} disabled={false} onChange={onChange} />);
    expect(screen.getByText(`${camposMemoria.length} campos lembrados`)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Editar' }));
    expect(screen.getByRole('button', { name: 'Concluir' })).toHaveAttribute('aria-expanded', 'true');
    const descricao = screen.getByRole('button', { name: /Descrição/ });
    expect(descricao).toHaveAttribute('aria-pressed', 'true');
    await userEvent.click(descricao);
    expect(onChange).toHaveBeenCalledWith(camposMemoria.filter((c) => c !== camposMemoria[0]));
  });

  it('singular e inclusão de campo desmarcado', async () => {
    const onChange = vi.fn();
    render(<MemoriaCampos value={[camposMemoria[0]]} disabled={false} onChange={onChange} />);
    expect(screen.getByText('1 campo lembrado')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /Pagador$/ }));
    expect(onChange).toHaveBeenCalledWith([camposMemoria[0], camposMemoria[1]]);
  });
});
