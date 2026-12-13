import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { NovaCompraPlanejadaPage } from './NovaCompraPlanejadaPage';
import { cadastrosApi } from '../../services/http/cadastros-api';
import { comprasPlanejadasApi } from '../../services/http/compras-planejadas-api';
import { selectDateInDateInput } from '../../test/date-input';
import { anexosApi } from '../../services/http/anexos-api';

const navigateMock = vi.fn();
vi.mock('../../services/http/anexos-api', () => ({ anexosApi: { enviar: vi.fn(), listar: vi.fn(), baixar: vi.fn() } }));

vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual<typeof import('react-router-dom')>('react-router-dom');

  return {
    ...actual,
    useNavigate: () => navigateMock
  };
});

vi.mock('../../services/http/cadastros-api', () => ({
  cadastrosApi: {
    pessoas: {
      listar: vi.fn()
    },
    contasGerenciais: {
      listar: vi.fn()
    }
  }
}));

vi.mock('../../services/http/compras-planejadas-api', () => ({
  comprasPlanejadasApi: {
    criar: vi.fn(),
    obterPorId: vi.fn(),
    atualizar: vi.fn()
  }
}));

function renderPage(path = '/compras-planejadas/novo') {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/compras-planejadas/novo" element={<NovaCompraPlanejadaPage />} />
        <Route path="/compras-planejadas/:id" element={<NovaCompraPlanejadaPage />} />
      </Routes>
    </MemoryRouter>
  );
}

describe('NovaCompraPlanejadaPage', () => {
  const tomorrow = new Date();

  beforeEach(() => {
    navigateMock.mockReset();
    vi.clearAllMocks();
    vi.mocked(anexosApi.enviar).mockReset().mockResolvedValue({ id: 'photo-1' } as never);
    vi.mocked(anexosApi.listar).mockReset().mockResolvedValue([]);
    vi.mocked(anexosApi.baixar).mockReset().mockResolvedValue(undefined);
    tomorrow.setDate(new Date().getDate() + 1);

    vi.mocked(cadastrosApi.contasGerenciais.listar).mockResolvedValue({
      items: [
        {
          id: 'cg-1',
          codigo: 'DES.10.01',
          descricao: 'Tecnologia',
          tipo: 'Despesa',
          contaPaiId: 'cg-parent',
          contaPaiDescricao: 'Despesas',
          ativo: true,
          aceitaLancamentos: true
        }
      ],
      page: 1,
      pageSize: 100,
      totalItems: 1,
      totalPages: 1
    } as never);

    vi.mocked(cadastrosApi.pessoas.listar).mockResolvedValue({
      items: [
        {
          id: 'p-1',
          nome: 'Michelle',
          tipoPessoa: 'Fisica',
          cpfCnpj: null,
          email: null,
          telefone: null,
          ativo: true
        }
      ],
      page: 1,
      pageSize: 100,
      totalItems: 1,
      totalPages: 1
    } as never);

    vi.mocked(comprasPlanejadasApi.criar).mockResolvedValue({
      id: 'cp-1',
      titulo: 'Notebook novo',
      descricao: 'Troca do equipamento principal',
      valorEstimado: 4500,
      dataDesejada: '2026-11-20',
      prioridade: 'Media',
      status: 'Planejada',
      parcelavel: true,
      quantidadeParcelasDesejada: 10,
      contaGerencialId: 'cg-1',
      contaGerencialDescricao: 'Tecnologia',
      pagadorId: 'p-1',
      pagadorNome: 'Michelle',
      link: 'https://loja.exemplo.com/notebook',
      observacao: 'Aguardar melhor janela',
      contaPagarGeradaId: null,
      convertidaEmContaPagarEmUtc: null,
      createdAtUtc: '2026-04-17T12:00:00Z',
      updatedAtUtc: '2026-04-17T12:00:00Z'
    });
  });

  async function fillRequired() {
    await screen.findByText('Classificação Técnica');
    fireEvent.change(screen.getByLabelText('Título da Compra'), { target: { value: 'Mouse novo' } });
    fireEvent.change(screen.getByLabelText('Valor Estimado (R$)'), { target: { value: '200' } });
    await userEvent.click(screen.getByLabelText('Conta Gerencial'));
    await userEvent.click(screen.getByRole('option', { name: 'DES.10.01 - Tecnologia' }));
    await userEvent.click(screen.getByLabelText('Pagador'));
    await userEvent.click(screen.getByRole('option', { name: 'Michelle' }));
  }

  it('não consulta fotos salvas ao criar uma compra nova', async () => {
    renderPage();
    await screen.findByLabelText('Título da Compra');
    expect(anexosApi.listar).not.toHaveBeenCalled();
  });

  it('salva sem data desejada enviando null', async () => {
    renderPage(); await fillRequired();
    expect(screen.getByText('Data desejada é opcional.')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Confirmar Planejamento' }));
    await waitFor(() => expect(comprasPlanejadasApi.criar).toHaveBeenCalledWith(expect.objectContaining({ dataDesejada: null })));
    expect(navigateMock).toHaveBeenCalledWith('/compras-planejadas');
  });

  it('solicita campos obrigatórios ao confirmar em vez de bloquear silenciosamente', async () => {
    renderPage(); await screen.findByText('Classificação Técnica');
    await userEvent.click(screen.getByRole('button', { name: 'Confirmar Planejamento' }));
    expect(await screen.findByText('Título é obrigatório.')).toBeInTheDocument();
    expect(screen.getByText('Pagador é obrigatório.')).toBeInTheDocument();
    expect(comprasPlanejadasApi.criar).not.toHaveBeenCalled();
  });

  it('envia fotos após salvar e navega somente ao concluir', async () => {
    renderPage(); await fillRequired();
    const photo = new File(['photo'], 'mouse.png', { type: 'image/png' });
    await userEvent.upload(screen.getByLabelText('Fotos do produto'), photo);
    expect(anexosApi.enviar).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole('button', { name: 'Confirmar Planejamento' }));
    await waitFor(() => expect(anexosApi.enviar).toHaveBeenCalledWith('compras-planejadas', 'cp-1', photo));
    expect(navigateMock).toHaveBeenCalledWith('/compras-planejadas');
  });

  it('repete só fotos pendentes sem criar outra compra quando upload falha', async () => {
    vi.mocked(anexosApi.enviar).mockResolvedValueOnce({ id: 'first' } as never).mockRejectedValueOnce(new Error('Falha de rede'));
    renderPage(); await fillRequired();
    const first = new File(['a'], 'frente.png', { type: 'image/png' });
    const second = new File(['b'], 'verso.png', { type: 'image/png' });
    await userEvent.upload(screen.getByLabelText('Fotos do produto'), [first, second]);
    await userEvent.click(screen.getByRole('button', { name: 'Confirmar Planejamento' }));
    expect(await screen.findByText(/Compra salva, mas não foi possível enviar todas as fotos/)).toBeInTheDocument();
    expect(navigateMock).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole('button', { name: 'Reenviar fotos pendentes' }));
    await waitFor(() => expect(navigateMock).toHaveBeenCalledWith('/compras-planejadas'));
    expect(comprasPlanejadasApi.criar).toHaveBeenCalledTimes(1);
    expect(anexosApi.enviar).toHaveBeenCalledTimes(3);
    expect(anexosApi.enviar).toHaveBeenLastCalledWith('compras-planejadas', 'cp-1', second);
  });

  it('mostra erro da API no campo JSON correspondente e um aviso visível', async () => {
    vi.mocked(comprasPlanejadasApi.criar).mockRejectedValueOnce({ response: { data: { errors: { '$.dataDesejada': ['Data inválida.'], request: ['Invalid request'] } } } });
    renderPage(); await fillRequired();
    await userEvent.click(screen.getByRole('button', { name: 'Confirmar Planejamento' }));
    expect(await screen.findByText('Data inválida.')).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent(/Revise os campos/);
  });

  it('renders the dedicated planning form sections', async () => {
    renderPage();

    expect(await screen.findByText('Classificação Técnica')).toBeInTheDocument();
    expect(screen.getByText('Configurações de Fluxo')).toBeInTheDocument();
    expect(screen.getByText('Pronto para salvar?')).toBeInTheDocument();
    expect(screen.getByLabelText('Título da Compra')).toBeInTheDocument();
    expect(screen.getByLabelText('Pagador')).toBeInTheDocument();
  });

  it('carrega pagadores com o mesmo filtro da recarga pós-cadastro rápido (BUG-30)', async () => {
    renderPage();
    await screen.findByText('Classificação Técnica');
    expect(cadastrosApi.pessoas.listar).toHaveBeenCalledWith({ page: 1, pageSize: 500, search: '', ativo: true, ehPagador: true });
  });

  it('desligar "Parcelável" limpa as parcelas desejadas e não envia valor oculto (BUG-30)', async () => {
    renderPage();
    await fillRequired();
    await userEvent.click(screen.getByLabelText('Parcelável'));
    fireEvent.change(screen.getByLabelText('Parcelas Desejadas'), { target: { value: '1' } });
    await userEvent.click(screen.getByLabelText('Parcelável'));
    expect(screen.queryByLabelText('Parcelas Desejadas')).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Confirmar Planejamento' }));

    await waitFor(() =>
      expect(comprasPlanejadasApi.criar).toHaveBeenCalledWith(expect.objectContaining({ parcelavel: false, quantidadeParcelasDesejada: null }))
    );
  });

  it('submits the planned purchase payload and navigates back to the planner', async () => {
    renderPage();

    expect(await screen.findByText('Classificação Técnica')).toBeInTheDocument();

    await userEvent.type(screen.getByLabelText('Título da Compra'), 'Notebook novo');
    await userEvent.type(screen.getByLabelText('Descrição Detalhada'), 'Troca do equipamento principal');

    fireEvent.change(screen.getByLabelText('Valor Estimado (R$)'), {
      target: { value: '4500' }
    });

    const tomorrowIso = `${tomorrow.getFullYear()}-${String(tomorrow.getMonth() + 1).padStart(2, '0')}-${String(tomorrow.getDate()).padStart(2, '0')}`;

    await selectDateInDateInput('Data Desejada', tomorrowIso);

    await userEvent.click(screen.getByLabelText('Parcelável'));
    fireEvent.change(screen.getByLabelText('Parcelas Desejadas'), {
      target: { value: '10' }
    });

    await userEvent.click(screen.getByLabelText('Conta Gerencial'));
    await userEvent.click(screen.getByRole('option', { name: 'DES.10.01 - Tecnologia' }));
    await userEvent.click(screen.getByLabelText('Pagador'));
    await userEvent.click(screen.getByRole('option', { name: 'Michelle' }));

    await userEvent.type(screen.getByLabelText('Link de Referência'), 'https://loja.exemplo.com/notebook');
    await userEvent.type(screen.getByLabelText('Observações Internas'), 'Aguardar melhor janela');

    const submitButton = screen.getByRole('button', { name: 'Confirmar Planejamento' });
    await waitFor(() => expect(submitButton).toBeEnabled());
    await userEvent.click(submitButton);

    await waitFor(() =>
      expect(comprasPlanejadasApi.criar).toHaveBeenCalledWith({
        titulo: 'Notebook novo',
        descricao: 'Troca do equipamento principal',
        valorEstimado: 4500,
        dataDesejada: tomorrowIso,
        prioridade: 'Media',
        status: 'Planejada',
        parcelavel: true,
        quantidadeParcelasDesejada: 10,
        contaGerencialId: 'cg-1',
        pagadorId: 'p-1',
        link: 'https://loja.exemplo.com/notebook',
        observacao: 'Aguardar melhor janela'
      })
    );

    expect(navigateMock).toHaveBeenCalledWith('/compras-planejadas');
  }, 30000);
  describe('edição (rota /compras-planejadas/:id)', () => {
    const geladeira = {
      id: 'cp-9',
      titulo: 'Geladeira',
      descricao: 'Frost free 400L',
      valorEstimado: 4000,
      dataDesejada: '2020-01-15',
      prioridade: 'Alta',
      status: 'Planejada',
      parcelavel: true,
      quantidadeParcelasDesejada: 10,
      contaGerencialId: 'cg-1',
      contaGerencialDescricao: 'Tecnologia',
      pagadorId: 'p-1',
      pagadorNome: 'Michelle',
      link: 'https://loja.exemplo.com/geladeira',
      observacao: 'Esperar promoção',
      contaPagarGeradaId: null,
      convertidaEmContaPagarEmUtc: null,
      createdAtUtc: '2026-04-17T12:00:00Z',
      updatedAtUtc: '2026-04-17T12:00:00Z'
    };

    beforeEach(() => {
      vi.mocked(comprasPlanejadasApi.obterPorId).mockResolvedValue(geladeira as never);
      vi.mocked(comprasPlanejadasApi.atualizar).mockResolvedValue(geladeira as never);
    });

    it('abre o formulário preenchido com a compra existente', async () => {
      renderPage('/compras-planejadas/cp-9');

      expect(await screen.findByDisplayValue('Geladeira')).toBeInTheDocument();
      expect(comprasPlanejadasApi.obterPorId).toHaveBeenCalledWith('cp-9');
      expect(screen.getByDisplayValue('Frost free 400L')).toBeInTheDocument();
      expect(screen.getByDisplayValue('https://loja.exemplo.com/geladeira')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Salvar alterações' })).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Confirmar Planejamento' })).not.toBeInTheDocument();
    });

    it('salva com atualizar na mesma compra, sem criar outra', async () => {
      renderPage('/compras-planejadas/cp-9');
      fireEvent.change(await screen.findByDisplayValue('Geladeira'), { target: { value: 'Geladeira inox' } });
      await userEvent.click(screen.getByRole('button', { name: 'Salvar alterações' }));

      await waitFor(() => expect(comprasPlanejadasApi.atualizar).toHaveBeenCalledTimes(1));
      expect(comprasPlanejadasApi.atualizar).toHaveBeenCalledWith('cp-9', expect.objectContaining({
        titulo: 'Geladeira inox',
        descricao: 'Frost free 400L',
        valorEstimado: 4000,
        dataDesejada: '2020-01-15',
        prioridade: 'Alta',
        status: 'Planejada',
        parcelavel: true,
        quantidadeParcelasDesejada: 10,
        contaGerencialId: 'cg-1',
        pagadorId: 'p-1',
        link: 'https://loja.exemplo.com/geladeira',
        observacao: 'Esperar promoção'
      }));
      expect(comprasPlanejadasApi.criar).not.toHaveBeenCalled();
      expect(navigateMock).toHaveBeenCalledWith('/compras-planejadas');
    });

    it('mantém o pagador salvo mesmo quando ele não veio na lista de pessoas', async () => {
      vi.mocked(comprasPlanejadasApi.obterPorId).mockResolvedValue({ ...geladeira, pagadorId: 'p-fora', pagadorNome: 'Carlos' } as never);
      renderPage('/compras-planejadas/cp-9');
      await screen.findByDisplayValue('Geladeira');
      await userEvent.click(screen.getByRole('button', { name: 'Salvar alterações' }));

      await waitFor(() => expect(comprasPlanejadasApi.atualizar).toHaveBeenCalledWith('cp-9', expect.objectContaining({ pagadorId: 'p-fora' })));
    });

    it('envia as fotos novas para a compra editada', async () => {
      renderPage('/compras-planejadas/cp-9');
      await screen.findByDisplayValue('Geladeira');
      const photo = new File(['photo'], 'geladeira.png', { type: 'image/png' });
      await userEvent.upload(screen.getByLabelText('Fotos do produto'), photo);
      await userEvent.click(screen.getByRole('button', { name: 'Salvar alterações' }));

      await waitFor(() => expect(anexosApi.enviar).toHaveBeenCalledWith('compras-planejadas', 'cp-9', photo));
    });

    it('mostra as fotos já salvas da compra e permite baixá-las', async () => {
      vi.mocked(anexosApi.listar).mockResolvedValue([
        { id: 'a-1', nomeArquivo: 'frente.jpg', mimeType: 'image/jpeg', tamanhoBytes: 2048, origem: 'Manual', criadoEmUtc: '2026-04-17T12:00:00Z', urlConteudo: '/api/v1/anexos/a-1/conteudo' }
      ]);
      renderPage('/compras-planejadas/cp-9');

      expect(await screen.findByText('frente.jpg')).toBeInTheDocument();
      expect(anexosApi.listar).toHaveBeenCalledWith('compras-planejadas', 'cp-9');
      expect(screen.getByText(/Fotos já salvas/i)).toBeInTheDocument();
      await userEvent.click(screen.getByRole('button', { name: 'Baixar foto frente.jpg' }));
      expect(anexosApi.baixar).toHaveBeenCalledWith('a-1', 'frente.jpg');
    });

    it('não bloqueia a edição quando as fotos salvas não carregam', async () => {
      vi.mocked(anexosApi.listar).mockRejectedValue(new Error('falha'));
      renderPage('/compras-planejadas/cp-9');

      expect(await screen.findByDisplayValue('Geladeira')).toBeInTheDocument();
      expect(await screen.findByText(/Não foi possível carregar as fotos já salvas/i)).toBeInTheDocument();
    });

    it('mostra erro e não abre formulário em branco quando a compra não carrega', async () => {
      vi.mocked(comprasPlanejadasApi.obterPorId).mockRejectedValue(new Error('Compra não encontrada.'));
      renderPage('/compras-planejadas/cp-9');

      expect(await screen.findByText('Compra não encontrada.')).toBeInTheDocument();
      expect(screen.queryByLabelText('Título da Compra')).not.toBeInTheDocument();
    });

    it('não permite editar compra já realizada', async () => {
      vi.mocked(comprasPlanejadasApi.obterPorId).mockResolvedValue({ ...geladeira, status: 'Comprada', contaPagarGeradaId: 'cp-conta' } as never);
      renderPage('/compras-planejadas/cp-9');

      expect(await screen.findByText(/já foi realizada e não pode ser editada/i)).toBeInTheDocument();
      expect(screen.queryByLabelText('Título da Compra')).not.toBeInTheDocument();
    });
  });
});
