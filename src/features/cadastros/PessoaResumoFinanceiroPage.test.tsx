import { render, screen } from '@testing-library/react';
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
  reembolsoPendente: 0,
  contasRecentes: [
    { id: 'c1', tipo: 'ContaPagar', descricao: 'Compra do mês', dataVencimento: '2026-12-10', valor: 150, status: 'Pendente' },
    { id: 'c2', tipo: 'ContaReceber', descricao: 'Devolução', dataVencimento: '2026-12-05', valor: 20, status: 'Recebida' }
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
  it('mostra o nome que a API envia em `nome` e classifica as contas pelo tipo do contrato', async () => {
    vi.mocked(pessoasApi.obterResumoFinanceiro).mockResolvedValue(resumo);
    renderPage();

    expect(await screen.findByRole('heading', { name: 'Resumo financeiro — Mercado Central' })).toBeInTheDocument();
    expect(screen.getAllByText('A pagar').length).toBeGreaterThan(0);
    expect(screen.getAllByText('A receber').length).toBeGreaterThan(0);
    expect(screen.getByText(/3 conta\(s\) em que a pessoa é recebedora/)).toBeInTheDocument();
  });

  it('não mostra travessão solto quando o nome vem vazio', async () => {
    vi.mocked(pessoasApi.obterResumoFinanceiro).mockResolvedValue({ ...resumo, nome: '' });
    renderPage();

    expect(await screen.findByRole('heading', { name: 'Resumo financeiro' })).toBeInTheDocument();
    expect(screen.queryByText(/Resumo financeiro —/)).not.toBeInTheDocument();
  });
});
