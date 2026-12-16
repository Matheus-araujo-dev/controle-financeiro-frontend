import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { MesclarPessoaPage } from './MesclarPessoaPage';

const pessoasMock = vi.hoisted(() => ({ obterPorId: vi.fn(), listar: vi.fn(), mesclar: vi.fn() }));
vi.mock('../../../services/http/cadastros-api', () => ({ cadastrosApi: { pessoas: pessoasMock } }));

const previa = {
  origemId: 'o1', origemNome: 'Clin Vet Amigo Bicho', destinoId: 'd1', destinoNome: 'Clínica veterinaria Amigo Bicho',
  simulado: true, contasPagar: 3, contasReceber: 0, participacoes: 0, recorrencias: 0, planos: 0, comprasPlanejadas: 0,
  itensWhatsapp: 0, categoriasMembroPadrao: 0, cartoesPadrao: 0, itensConciliacao: 0, memoriasEstabelecimento: 0,
  chavesPix: 1, contasBancarias: 0, reembolsosRecorrentes: 0, total: 4, origemStatus: 'Cadastrada',
  referencias: [{ tabela: 'ContaPagar', campo: 'RecebedorId', rotulo: 'conta(s) a pagar como recebedor', quantidade: 3 }],
  conflitos: [{ tipo: 'chave_pix', descricao: 'Chave Pix x@y.com já existe no destino: fica a do destino.', bloqueia: false }]
};

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 }, mutations: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={['/pessoas/o1/mesclar']}>
        <Routes>
          <Route path="/pessoas/:id/mesclar" element={<MesclarPessoaPage />} />
          <Route path="/pessoas" element={<p>lista</p>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>
  );
}

async function escolherDestino(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole('combobox'));
  await user.click(await screen.findByRole('option', { name: 'Clínica veterinaria Amigo Bicho' }));
}

describe('MesclarPessoaPage (cadastro duplicado)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    pessoasMock.obterPorId.mockResolvedValue({ id: 'o1', nome: 'Clin Vet Amigo Bicho', status: 'Cadastrada' });
    pessoasMock.listar.mockResolvedValue({
      items: [{ id: 'd1', nome: 'Clínica veterinaria Amigo Bicho', status: 'Cadastrada' }],
      page: 1, pageSize: 200, totalItems: 1, totalPages: 1
    });
    pessoasMock.mesclar.mockImplementation((_id: string, _destino: string, simular: boolean) =>
      Promise.resolve({ ...previa, simulado: simular }));
  });

  it('aceita origem cadastrada, mostra contagens e conflitos e confirma', async () => {
    const user = userEvent.setup();
    renderPage();
    expect(await screen.findByText('Cadastro duplicado')).toBeInTheDocument();
    await escolherDestino(user);

    expect(await screen.findByText(/Chave Pix x@y.com/)).toBeInTheDocument();
    expect(screen.getByText('Contas a pagar')).toBeInTheDocument();
    await waitFor(() => expect(pessoasMock.mesclar).toHaveBeenCalledWith('o1', 'd1', true));

    await user.click(screen.getByRole('button', { name: /Mesclar e mover 4/ }));
    await waitFor(() => expect(pessoasMock.mesclar).toHaveBeenCalledWith('o1', 'd1', false));
  });

  it('desabilita a confirmação quando há conflito que bloqueia', async () => {
    pessoasMock.mesclar.mockResolvedValue({
      ...previa,
      conflitos: [{ tipo: 'participacao', descricao: 'As duas pessoas participam de 1 conta dividida em comum.', bloqueia: true }]
    });
    const user = userEvent.setup();
    renderPage();
    await screen.findByText('Cadastro duplicado');
    await escolherDestino(user);
    expect(await screen.findByText(/participam de 1 conta/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Mesclar e mover/ })).toBeDisabled();
  });
});
