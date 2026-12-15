import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { RevisaoPessoasPage } from './RevisaoPessoasPage';

const pessoasMock = vi.hoisted(() => ({
  sugestoesPromocao: vi.fn(),
  candidatasArquivamento: vi.fn(),
  promover: vi.fn(),
  dispensarSugestao: vi.fn()
}));
const loteMock = vi.hoisted(() => ({ executar: vi.fn() }));

vi.mock('../../../services/http/cadastros-api', () => ({ cadastrosApi: { pessoas: pessoasMock } }));
vi.mock('../../../services/http/lote-api', () => ({ loteApi: loteMock }));

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 }, mutations: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <RevisaoPessoasPage />
      </MemoryRouter>
    </QueryClientProvider>
  );
}

describe('RevisaoPessoasPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    pessoasMock.sugestoesPromocao.mockResolvedValue([{ id: 's1', nome: 'Padaria', contasUltimos90Dias: 3, totalContas: 4 }]);
    pessoasMock.candidatasArquivamento.mockResolvedValue([
      { id: 'c1', nome: 'Antigo', status: 'Cadastrada', ultimaContaEm: null, totalContas: 0 }
    ]);
    pessoasMock.promover.mockResolvedValue({});
    pessoasMock.dispensarSugestao.mockResolvedValue(undefined);
    loteMock.executar.mockResolvedValue({ ok: 1, recusados: 0, erros: 0 });
  });

  it('promove e dispensa sugestões', async () => {
    const user = userEvent.setup();
    renderPage();
    expect(await screen.findByText('Padaria')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Promover' }));
    await waitFor(() => expect(pessoasMock.promover).toHaveBeenCalledWith('s1'));
    await user.click(screen.getByRole('button', { name: 'Agora não' }));
    await waitFor(() => expect(pessoasMock.dispensarSugestao).toHaveBeenCalledWith('s1'));
  });

  it('arquiva selecionadas em lote', async () => {
    const user = userEvent.setup();
    renderPage();
    expect((await screen.findAllByText('Antigo')).length).toBeGreaterThan(0);
    const checks = screen.getAllByRole('checkbox');
    await user.click(checks[checks.length - 1]);
    await user.click(screen.getByRole('button', { name: /Arquivar 1 selecionada/ }));
    await user.click(await screen.findByRole('button', { name: 'Arquivar' }));
    await waitFor(() =>
      expect(loteMock.executar).toHaveBeenCalledWith('pessoas', [{ acao: 'arquivar', id: 'c1' }], { simular: false })
    );
  });
});
