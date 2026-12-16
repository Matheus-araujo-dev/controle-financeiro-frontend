import React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { financeiroApi } from '../../services/http/financeiro-api';
import { ReembolsoRecorrenteDetailPage } from './ReembolsoRecorrenteDetailPage';

vi.mock('../../store/notification-store', () => ({ notify: vi.fn() }));
vi.mock('../../services/http/financeiro-api', () => ({
  financeiroApi: {
    reembolsos: {
      obterRecorrente: vi.fn(),
      previaPropagacao: vi.fn(),
      propagar: vi.fn(),
      cancelar: vi.fn()
    }
  }
}));

const detalhe = {
  modelo: {
    grupoReembolsoId: 'grp-1', regraRecorrenciaId: 'rec-nextfit', valorTotal: 272, diaVencimento: 15, deslocamentoMeses: 0,
    competenciaInicial: '2027-01', pagadoresIds: ['p-1'], pagadoresNomes: ['Atitude Pilates'], recebedorId: 'p-2',
    recebedorNome: 'Michelle', formaPagamentoId: 'f-1', contasGerenciaisIds: [], descricao: 'Reembolso Nextfit'
  },
  recorrenciaDespesaId: 'rec-nextfit',
  recorrenciaDespesaDescricao: 'Nextfit',
  recorrenciaDespesaValor: 271.9,
  ativa: true,
  encerrada: false,
  dataInicio: '2027-01-15',
  dataFim: '2027-02-15',
  proximaContaEmAbertoId: 'cr-1',
  ocorrencias: [
    { contaReceberId: 'cr-1', dataVencimento: '2027-01-15', valor: 272, statusCodigo: 'FUTURO', statusNome: 'Futuro', pagadorNome: 'Atitude Pilates', recebedorNome: 'Michelle', emAberto: true },
    { contaReceberId: 'cr-2', dataVencimento: '2027-02-15', valor: 272, statusCodigo: 'FUTURO', statusNome: 'Futuro', pagadorNome: 'Atitude Pilates', recebedorNome: 'Michelle', emAberto: true }
  ]
};

function renderPage() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={['/recorrencias/reembolso/grp-1']}>
        <Routes>
          <Route path="/recorrencias/reembolso/:grupoId" element={<ReembolsoRecorrenteDetailPage />} />
          <Route path="/recorrencias/:id" element={<div>detalhe despesa</div>} />
          <Route path="/recorrencias" element={<div>lista</div>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>
  );
}

describe('ReembolsoRecorrenteDetailPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(financeiroApi.reembolsos.obterRecorrente).mockResolvedValue(detalhe as never);
  });

  it('mostra modelo, período, pessoas, ocorrências e o vínculo com a despesa', async () => {
    renderPage();
    expect(await screen.findByText('Reembolso Nextfit')).toBeInTheDocument();
    expect(screen.getByText('Dia 15')).toBeInTheDocument();
    expect(screen.getByText('15/01/2027 a 15/02/2027')).toBeInTheDocument();
    expect(screen.getByText('Ocorrências geradas (2)')).toBeInTheDocument();
    await userEvent.click(screen.getByTestId('link-despesa-origem'));
    expect(await screen.findByText('detalhe despesa')).toBeInTheDocument();
  });

  it('edita com escopo e mostra a prévia antes de propagar', async () => {
    vi.mocked(financeiroApi.reembolsos.previaPropagacao).mockResolvedValue({
      escopo: 'EstaEFuturas', totalAlteradas: 2, liquidadasIgnoradas: 0, resumo: '2 reembolsos mudam', itens: [
        { contaReceberId: 'cr-1', vencimentoAtual: '2027-01-15', vencimentoNovo: '2027-01-10', valorAtual: 272, valorNovo: 272, editadaIndividualmente: false }
      ]
    } as never);
    vi.mocked(financeiroApi.reembolsos.propagar).mockResolvedValue({ resumo: 'ok' } as never);
    renderPage();
    const dia = await screen.findByLabelText('Dia do vencimento');
    await userEvent.clear(dia);
    await userEvent.type(dia, '10');
    await userEvent.click(screen.getByRole('button', { name: 'Aplicar alterações' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Esta e as futuras em aberto' }));
    expect(financeiroApi.reembolsos.previaPropagacao).toHaveBeenCalledWith('grp-1',
      expect.objectContaining({ contaReceberId: 'cr-1', escopo: 'EstaEFuturas', diaVencimento: 10, valor: null }));
    expect(await screen.findByText('2 reembolsos mudam')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Confirmar' }));
    await waitFor(() => expect(financeiroApi.reembolsos.propagar).toHaveBeenCalled());
  });

  it('cancela os reembolsos futuros em aberto', async () => {
    vi.mocked(financeiroApi.reembolsos.cancelar).mockResolvedValue({ contasReceberCanceladas: 2 } as never);
    renderPage();
    await userEvent.click(await screen.findByRole('button', { name: /Cancelar reembolsos futuros/ }));
    const dialog = await screen.findByRole('dialog');
    await userEvent.click(within(dialog).getByRole('button', { name: /Cancelar reembolsos futuros/ }));
    await waitFor(() => expect(financeiroApi.reembolsos.cancelar).toHaveBeenCalledWith('grp-1'));
    expect(await screen.findByText('lista')).toBeInTheDocument();
  });
});
