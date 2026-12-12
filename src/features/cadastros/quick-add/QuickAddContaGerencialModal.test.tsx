import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { cadastrosApi } from '../../../services/http/cadastros-api';
import { QuickAddContaGerencialModal } from './QuickAddContaGerencialModal';

vi.mock('../../../services/http/cadastros-api', () => ({
  cadastrosApi: {
    contasGerenciais: {
      criar: vi.fn(),
      listar: vi.fn().mockResolvedValue({ items: [] })
    }
  }
}));

describe('QuickAddContaGerencialModal', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('normalizes optional guid fields as null when creating a root account', async () => {
    vi.mocked(cadastrosApi.contasGerenciais.criar).mockResolvedValue({
      id: 'cg1',
      codigo: null,
      descricao: 'Alimentacao',
      tipo: 'Despesa',
      contaPaiId: null,
      contaPaiDescricao: null,
      membroPadraoId: null,
      membroPadraoNome: null,
      contaGerencialContrariaId: null,
      contaGerencialContrariaNome: null,
      ativo: true,
      aceitaLancamentos: true,
      ehPadraoRecebimentoFaturaCartao: false,
      createdAtUtc: '2026-04-01T00:00:00Z',
      updatedAtUtc: '2026-04-01T00:00:00Z'
    });

    const onSuccess = vi.fn();
    const onClose = vi.fn();
    render(
      <QuickAddContaGerencialModal open onClose={onClose} onSuccess={onSuccess} />
    );

    const input = document.querySelector('input');
    expect(input).not.toBeNull();
    fireEvent.change(input!, { target: { value: 'Alimentacao' } });
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar Cadastro' }));

    await waitFor(() => {
      expect(cadastrosApi.contasGerenciais.criar).toHaveBeenCalledWith(
        expect.objectContaining({
          descricao: 'Alimentacao',
          contaPaiId: null,
          membroPadraoId: null
        })
      );
    });
    expect(onSuccess).toHaveBeenCalledWith('cg1', 'Alimentacao');
  });

  it('trocar a natureza limpa a conta pai escolhida (BUG-25)', async () => {
    vi.mocked(cadastrosApi.contasGerenciais.listar).mockImplementation((filters: { tipo?: string }) =>
      Promise.resolve({
        items: filters.tipo === 'Despesa'
          ? [{ id: 'pai-d', codigo: '1', descricao: 'Moradia', tipo: 'Despesa', aceitaLancamentos: false }]
          : [{ id: 'pai-r', codigo: '2', descricao: 'Salários', tipo: 'Receita', aceitaLancamentos: false }]
      } as never)
    );
    vi.mocked(cadastrosApi.contasGerenciais.criar).mockResolvedValue({ id: 'cg2', codigo: null, descricao: 'Bônus' } as never);

    render(<QuickAddContaGerencialModal open onClose={vi.fn()} onSuccess={vi.fn()} />);
    fireEvent.change(document.querySelector('input')!, { target: { value: 'Bônus' } });

    fireEvent.focus(screen.getByRole('combobox', { name: 'Conta pai' }));
    fireEvent.click(await screen.findByRole('button', { name: /Moradia/ }));

    fireEvent.focus(screen.getByRole('combobox', { name: 'Natureza' }));
    fireEvent.click(screen.getByRole('button', { name: 'Receita' }));
    await waitFor(() => expect(cadastrosApi.contasGerenciais.listar).toHaveBeenLastCalledWith(expect.objectContaining({ tipo: 'Receita' })));

    fireEvent.click(screen.getByRole('button', { name: 'Confirmar Cadastro' }));
    await waitFor(() =>
      expect(cadastrosApi.contasGerenciais.criar).toHaveBeenCalledWith(expect.objectContaining({ tipo: 'Receita', contaPaiId: null }))
    );
  });

  it('mostra a mensagem da API quando o cadastro é recusado', async () => {
    vi.mocked(cadastrosApi.contasGerenciais.criar).mockRejectedValue(new Error('Conta pai deve ter a mesma natureza.'));
    render(<QuickAddContaGerencialModal open onClose={vi.fn()} onSuccess={vi.fn()} />);
    fireEvent.change(document.querySelector('input')!, { target: { value: 'X' } });
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar Cadastro' }));
    expect(await screen.findByText('Conta pai deve ter a mesma natureza.')).toBeInTheDocument();
  });
});
