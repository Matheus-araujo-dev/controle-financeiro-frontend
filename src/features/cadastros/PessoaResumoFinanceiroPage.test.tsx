import { render, screen, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { PessoaResumoFinanceiroPage } from './PessoaResumoFinanceiroPage';
import { pessoasApi, type ResumoFinanceiroPessoa } from '../../services/http/pessoas-api';

vi.mock('../../services/http/pessoas-api', () => ({ pessoasApi: { obterResumoFinanceiro: vi.fn() } }));

const resumo: ResumoFinanceiroPessoa = {
  pessoaId: 'p1',
  nome: 'Mercado Central',
  totalAPagarPendente: 150,
  totalPago: 300,
  totalAPagarVencido: 0,
  quantidadeContasPagar: 3,
  totalAReceberPendente: 0,
  totalRecebido: 0,
  totalAReceberVencido: 0,
  quantidadeContasReceber: 1,
  reembolsoPendente: 40,
  aPagar: { pendente: 1250, liquidado: 300, vencido: 200, quantidade: 12 },
  aReceber: { pendente: 150, liquidado: 0, vencido: 0, quantidade: 3 },
  contasRecentes: [
    { id: 'c1', tipo: 'ContaPagar', descricao: 'Compra do mês', dataVencimento: '2026-12-10', valor: 150, status: 'Pendente', direcao: 'AReceber' },
    { id: 'c2', tipo: 'ContaPagar', descricao: 'Aluguel', dataVencimento: '2026-12-05', valor: 1250, status: 'Vencida', direcao: 'APagar' }
  ]
};

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={['/pessoas/p1/resumo-financeiro']}>
        <Routes>
          <Route path="/pessoas/:id/resumo-financeiro" element={<PessoaResumoFinanceiroPage />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>
  );
}

describe('PessoaResumoFinanceiroPage (API-13)', () => {
  it('mostra as duas direções do ponto de vista da pessoa (aPagar/aReceber) e não os totais antigos', async () => {
    vi.mocked(pessoasApi.obterResumoFinanceiro).mockResolvedValue(resumo);
    renderPage();

    expect(await screen.findByText('Mercado Central')).toBeInTheDocument();
    const deve = screen.getByRole('region', { name: 'A pessoa deve' });
    expect(within(deve).getByText(/1\.250,00/)).toBeInTheDocument();
    expect(within(deve).getByText(/12 contas/)).toBeInTheDocument();
    const temAReceber = screen.getByRole('region', { name: 'A pessoa tem a receber' });
    expect(within(temAReceber).getByText(/3 contas/)).toBeInTheDocument();
    // 300 de "totalPago" (visão antiga) não aparece como "Pago".
    expect(screen.queryByText('A pagar (pendente)')).not.toBeInTheDocument();
  });

  it('classifica as contas recentes pela direção do contrato', async () => {
    vi.mocked(pessoasApi.obterResumoFinanceiro).mockResolvedValue(resumo);
    renderPage();

    const linhaCompra = (await screen.findAllByText('Compra do mês'))[0].closest('tr, article') as HTMLElement;
    expect(within(linhaCompra).getByText('Tem a receber')).toBeInTheDocument();
    const linhaAluguel = screen.getAllByText('Aluguel')[0].closest('tr, article') as HTMLElement;
    expect(within(linhaAluguel).getByText('Deve')).toBeInTheDocument();
  });

  it('não mostra travessão solto quando o nome vem vazio', async () => {
    vi.mocked(pessoasApi.obterResumoFinanceiro).mockResolvedValue({ ...resumo, nome: '' });
    renderPage();

    expect(await screen.findByText('Pessoa sem nome')).toBeInTheDocument();
    expect(screen.queryByText(/Resumo financeiro —/)).not.toBeInTheDocument();
  });
});
