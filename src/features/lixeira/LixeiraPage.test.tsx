import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { LixeiraPage } from './LixeiraPage';
import { loteApi } from '../../services/http/lote-api';

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <LixeiraPage />
      </MemoryRouter>
    </QueryClientProvider>
  );
}

describe('LixeiraPage', () => {
  afterEach(() => vi.restoreAllMocks());

  it('lista por tipo com dias restantes e restaura em lote com uma confirmação', async () => {
    vi.spyOn(loteApi, 'listarLixeira').mockResolvedValue({
      itens: [
        { tipo: 'pessoa', id: 'p1', descricao: 'Leroy merlin', valor: null, excluidoEmUtc: '2026-12-10T10:00:00Z', expiraEmUtc: '2027-01-09T10:00:00Z', diasRestantes: 25, dependentes: 1 },
        { tipo: 'conta_pagar', id: 'c1', descricao: 'Aluguel', valor: 1200, excluidoEmUtc: '2026-12-14T10:00:00Z', expiraEmUtc: '2027-01-13T10:00:00Z', diasRestantes: 2, dependentes: 0 }
      ],
      total: 2,
      pagina: 1,
      tamanhoPagina: 20
    });
    const restaurar = vi.spyOn(loteApi, 'restaurar').mockImplementation(async (itens, opcoes) => ({
      operacaoId: opcoes?.simular ? null : 'op-1',
      simulado: !!opcoes?.simular,
      atomico: false,
      total: itens.length,
      ok: itens.length,
      recusados: 0,
      erros: 0,
      itens: itens.map((item, indice) => ({ indice, status: 'ok' as const, id: item.id }))
    }));

    renderPage();
    expect(await screen.findByText('Leroy merlin')).toBeInTheDocument();
    expect(screen.getAllByText(/Pessoa/).length).toBeGreaterThan(0);
    expect(screen.getAllByText('25 dias').length).toBeGreaterThan(0);
    expect(screen.getAllByText('2 dias').length).toBeGreaterThan(0);

    await userEvent.click(screen.getAllByRole('checkbox', { name: 'Selecionar Leroy merlin' })[0]);
    await userEvent.click(screen.getAllByRole('checkbox', { name: 'Selecionar Aluguel' })[0]);
    await userEvent.click(screen.getByRole('button', { name: 'Restaurar selecionados' }));

    expect(await screen.findByText('2 de 2 podem ser processados')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Restaurar 2' }));
    await waitFor(() => expect(restaurar).toHaveBeenLastCalledWith([{ tipo: 'pessoa', id: 'p1' }, { tipo: 'conta_pagar', id: 'c1' }], { simular: false }));
  });
});
