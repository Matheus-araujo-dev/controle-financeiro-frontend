import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { LoteDialog } from './LoteDialog';
import type { LoteResponse } from '../../services/http/lote-api';

const previa: LoteResponse = {
  operacaoId: null,
  simulado: true,
  atomico: false,
  total: 2,
  ok: 1,
  recusados: 1,
  erros: 0,
  itens: [
    { indice: 0, status: 'ok', id: 'p1', detalhe: 'memória de estabelecimento removida (2)' },
    { indice: 1, status: 'recusado', id: 'p2', motivo: 'Pessoa possui lançamentos.' }
  ]
};

const final: LoteResponse = { ...previa, simulado: false, operacaoId: 'op-1' };

describe('LoteDialog', () => {
  it('abre com a prévia, mostra o resultado por item e executa com uma confirmação', async () => {
    const executar = vi.fn((simular: boolean) => Promise.resolve(simular ? previa : final));
    const onConcluido = vi.fn();
    render(
      <LoteDialog open titulo="Excluir pessoas" acao="Excluir" rotulos={['Leroy merlin', 'Mercado']} executar={executar} onClose={vi.fn()} onConcluido={onConcluido} />
    );

    expect(await screen.findByTestId('lote-resumo')).toHaveTextContent('1 de 2 podem ser processados · 1 recusado(s)');
    const lista = screen.getByTestId('lote-itens');
    expect(within(lista).getByText('memória de estabelecimento removida (2)')).toBeInTheDocument();
    expect(within(lista).getByText('Pessoa possui lançamentos.')).toBeInTheDocument();
    expect(executar).toHaveBeenCalledWith(true);

    await userEvent.click(screen.getByRole('button', { name: 'Excluir 1' }));
    await waitFor(() => expect(onConcluido).toHaveBeenCalledWith(final));
    expect(executar).toHaveBeenLastCalledWith(false);
    expect(screen.getByTestId('lote-resumo')).toHaveTextContent('1 de 2 processados');
    expect(screen.getByRole('dialog', { name: /resultado/ })).toBeInTheDocument();
  });

  it('não deixa confirmar quando nenhum item pode ser processado', async () => {
    const executar = vi.fn(() => Promise.resolve({ ...previa, ok: 0, recusados: 2, itens: previa.itens.map((i) => ({ ...i, status: 'recusado' as const })) }));
    render(<LoteDialog open titulo="Excluir" acao="Excluir" rotulos={['A', 'B']} executar={executar} onClose={vi.fn()} />);
    await screen.findByText(/0 de 2/);
    expect(screen.getByRole('button', { name: 'Excluir 0' })).toBeDisabled();
  });

  it('mostra a falha da simulação', async () => {
    const executar = vi.fn(() => Promise.reject(new Error('Lote acima de 500 itens.')));
    render(<LoteDialog open titulo="Excluir" acao="Excluir" rotulos={['A']} executar={executar} onClose={vi.fn()} />);
    expect(await screen.findByText('Lote acima de 500 itens.')).toBeInTheDocument();
  });
});
