import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { FaturaCodigoPagamentoCard } from './FaturaCodigoPagamentoCard';
import { financeiroApi } from '../../services/http/financeiro-api';
import { useAuthStore } from '../../store/auth-store';

vi.mock('../../services/http/financeiro-api', () => ({
  financeiroApi: { faturas: { definirCodigoPagamento: vi.fn() } }
}));

const BOLETO = '00190500954014481606906809350314337370000000100';

function renderCard(props: Partial<Parameters<typeof FaturaCodigoPagamentoCard>[0]['fatura']> = {}, onAtualizada = vi.fn()) {
  const client = new QueryClient({ defaultOptions: { mutations: { retry: false } } });
  const fatura = {
    id: 'f1', statusCodigo: 'FECHADA' as const, codigoPagamento: null, tipoCodigoPagamento: null,
    valorTotal: 100, dataVencimento: '2026-12-10', ...props
  };
  render(
    <QueryClientProvider client={client}>
      <FaturaCodigoPagamentoCard fatura={fatura} onAtualizada={onAtualizada} />
    </QueryClientProvider>
  );
  return onAtualizada;
}

function comPapel(papel: string | null) {
  useAuthStore.setState({
    currentUser: { userId: 'u1', displayName: 'Ana', workspace: papel ? { id: 'w1', nome: 'Casa', papel } : null }
  } as never);
}

describe('FaturaCodigoPagamentoCard', () => {
  beforeEach(() => vi.clearAllMocks());
  afterEach(() => useAuthStore.setState({ currentUser: null, token: null } as never));

  it.each(['Membro', 'Administrador'])('%s vê Copiar, Editar e Remover e remove pela API', async (papel) => {
    comPapel(papel);
    vi.mocked(financeiroApi.faturas.definirCodigoPagamento).mockResolvedValue({ id: 'f1' } as never);
    renderCard({ codigoPagamento: BOLETO, tipoCodigoPagamento: 'BOLETO_BANCARIO' });
    expect(screen.getByRole('button', { name: /copiar/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /editar código/i })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /remover/i }));
    await userEvent.click(screen.getByRole('button', { name: 'Remover código' }));
    await waitFor(() => expect(financeiroApi.faturas.definirCodigoPagamento).toHaveBeenCalledWith('f1', null));
  });

  it('Membro informa o código numa fatura sem código', async () => {
    comPapel('Membro');
    vi.mocked(financeiroApi.faturas.definirCodigoPagamento).mockResolvedValue({ id: 'f1' } as never);
    renderCard();
    await userEvent.click(screen.getByRole('button', { name: /informar código/i }));
    await userEvent.type(screen.getByLabelText(/código de pagamento \(pix ou boleto\)/i), BOLETO);
    await userEvent.click(screen.getByRole('button', { name: /salvar código/i }));
    await waitFor(() => expect(financeiroApi.faturas.definirCodigoPagamento).toHaveBeenCalledWith('f1', BOLETO));
  });

  it('Visualizador só copia: sem Editar nem Remover', () => {
    comPapel('Visualizador');
    renderCard({ codigoPagamento: BOLETO, tipoCodigoPagamento: 'BOLETO_BANCARIO' });
    expect(screen.getByRole('button', { name: /copiar/i })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /editar código/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /remover/i })).not.toBeInTheDocument();
  });

  it('não aparece em fatura aberta', () => {
    renderCard({ statusCodigo: 'ABERTA' });
    expect(screen.queryByLabelText('Código de pagamento da fatura')).not.toBeInTheDocument();
  });

  it('mostra o código com botão de copiar e remove pela API', async () => {
    vi.mocked(financeiroApi.faturas.definirCodigoPagamento).mockResolvedValue({ id: 'f1' } as never);
    const onAtualizada = renderCard({ codigoPagamento: BOLETO, tipoCodigoPagamento: 'BOLETO_BANCARIO' });
    expect(screen.getByTestId('fatura-codigo-pagamento')).toHaveTextContent('00190.50095');
    expect(screen.getByRole('button', { name: /copiar/i })).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: /remover/i }));
    await userEvent.click(screen.getByRole('button', { name: 'Remover código' }));
    await waitFor(() => expect(financeiroApi.faturas.definirCodigoPagamento).toHaveBeenCalledWith('f1', null));
    expect(onAtualizada).toHaveBeenCalled();
  });

  it('valida antes de salvar e envia o código normalizado', async () => {
    vi.mocked(financeiroApi.faturas.definirCodigoPagamento).mockResolvedValue({ id: 'f1' } as never);
    renderCard();
    await userEvent.click(screen.getByRole('button', { name: /informar código/i }));
    const campo = screen.getByLabelText(/código de pagamento \(pix ou boleto\)/i);
    await userEvent.type(campo, '123');
    expect(screen.getByRole('button', { name: /salvar código/i })).toBeDisabled();

    await userEvent.clear(campo);
    await userEvent.type(campo, '00190.50095 40144.816069 06809.350314 3 37370000000100');
    await userEvent.click(screen.getByRole('button', { name: /salvar código/i }));
    await waitFor(() => expect(financeiroApi.faturas.definirCodigoPagamento).toHaveBeenCalledWith('f1', BOLETO));
  });
});
