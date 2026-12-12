import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ImportarFaturaPage } from './ImportarFaturaPage';
import { cadastrosApi } from '../../services/http/cadastros-api';
import { financeiroApi } from '../../services/http/financeiro-api';
import { agenteApi } from '../../services/http/agente-api';

// Mock AntD Dragger so beforeUpload is reachable in jsdom
vi.mock('antd', async () => {
  const actual = await vi.importActual<typeof import('antd')>('antd');
  return {
    ...actual,
    Upload: Object.assign(
      {},
      actual.Upload,
      {
        Dragger: ({ beforeUpload, disabled, children, accept }: {
          beforeUpload?: (f: File) => unknown;
          disabled?: boolean;
          children?: React.ReactNode;
          accept?: string;
        }) => (
          <div data-testid="dragger-area">
            {children}
            <input
              type="file"
              data-testid="dragger-input"
              disabled={disabled}
              accept={accept}
              onChange={e => {
                const file = e.target.files?.[0];
                if (file && !disabled && beforeUpload) void beforeUpload(file);
              }}
            />
          </div>
        )
      }
    ),
  };
});

vi.mock('../../services/http/cadastros-api', () => ({
  cadastrosApi: {
    cartoes: { listar: vi.fn() },
    pessoas: { listar: vi.fn() },
    contasGerenciais: { listar: vi.fn() }
  }
}));

vi.mock('../../services/http/financeiro-api', () => ({
  financeiroApi: {
    faturas: {
      importar: {
        preview: vi.fn(),
        confirmar: vi.fn()
      }
    }
  }
}));

vi.mock('../../store/notification-store', () => ({ notify: vi.fn() }));

vi.mock('../../services/http/agente-api', () => ({
  agenteApi: {
    categorizar: vi.fn()
  }
}));

const mockCartoes = {
  items: [
    { id: 'c1', nome: 'Nubank', numeroFinal: '1234', diaFechamentoFatura: 10, diaVencimentoFatura: 20,
      contaBancariaPagamentoPadraoId: null, limiteCredito: null, usaLimiteCompartilhado: false,
      limiteEfetivo: null, limiteComprometido: 0, limiteDisponivel: null, ativo: true,
      icone: null, cor: null, bandeira: 'Mastercard',
      recebedorPadraoFaturaId: null, formaPagamentoPadraoFaturaId: null }
  ],
  page: 1, pageSize: 100, totalItems: 1, totalPages: 1
};

const mockPessoas = {
  items: [{ id: 'p1', nome: 'Mercado Extra', ativo: true }],
  page: 1, pageSize: 200, totalItems: 1, totalPages: 1
};

const mockContasGerenciais = {
  items: [{ id: 'cg1', descricao: 'Alimentação', codigo: '3.1', ativo: true, aceitaLancamentos: true }],
  page: 1, pageSize: 200, totalItems: 1, totalPages: 1
};

const mockPreviewNovos = [
  { dataTransacao: '2026-06-10', descricao: 'Supermercado Extra', valor: 150.0, jaImportado: false, chaveImportacao: 'key1' },
  { dataTransacao: '2026-06-12', descricao: 'Farmácia', valor: 40.0, jaImportado: false, chaveImportacao: 'key2' }
];

function setupMocks() {
  vi.mocked(cadastrosApi.cartoes.listar).mockResolvedValue(mockCartoes as never);
  vi.mocked(cadastrosApi.pessoas.listar).mockResolvedValue(mockPessoas as never);
  vi.mocked(cadastrosApi.contasGerenciais.listar).mockResolvedValue(mockContasGerenciais as never);
  vi.mocked(agenteApi.categorizar).mockResolvedValue({
    itens: [
      { contaGerencialId: 'cg1', contaGerencialDescricao: 'Alimentação', confianca: 0.95 },
      { contaGerencialId: 'cg1', contaGerencialDescricao: 'Alimentação', confianca: 0.5 }
    ]
  } as never);
}

async function uploadFile(file: File) {
  await userEvent.upload(screen.getByTestId('dragger-input') as HTMLInputElement, file);
}

async function selecionar(campo: string, opcao: string) {
  await userEvent.click(screen.getByRole('combobox', { name: campo }));
  await userEvent.click(await screen.findByRole('button', { name: opcao }));
}

describe('ImportarFaturaPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setupMocks();
    window.HTMLElement.prototype.scrollIntoView = vi.fn();
    vi.mocked(financeiroApi.faturas.importar.confirmar).mockResolvedValue({ contasCriadas: 1, contasDuplicadas: 0 });
  });

  it('envia vencimento da fatura e parcela identificados no arquivo, igual ao modal da lista', async () => {
    vi.mocked(financeiroApi.faturas.importar.preview).mockResolvedValue({
      itens: [{ ...mockPreviewNovos[0], dataVencimentoFatura: '2026-09-20', numeroParcela: 4, quantidadeParcelas: 6 }],
      valorTotal: 150, totalItens: 1, avisoFormato: 'Bradesco conferido'
    });
    render(<ImportarFaturaPage />);
    await waitFor(() => expect(cadastrosApi.cartoes.listar).toHaveBeenCalled());
    await selecionar('Cartão', 'Nubank •••• 1234');
    await selecionar('Recebedor padrão', 'Mercado Extra');
    await uploadFile(new File(['%PDF'], 'bradesco.pdf', { type: 'application/pdf' }));
    await screen.findByText('Supermercado Extra');

    await userEvent.click(await screen.findByRole('button', { name: /Importar/i }));

    await waitFor(() => expect(financeiroApi.faturas.importar.confirmar).toHaveBeenCalledWith({
      cartaoId: 'c1',
      recebedorPadraoId: 'p1',
      itens: [expect.objectContaining({
        chaveImportacao: 'key1',
        dataVencimentoFatura: '2026-09-20',
        numeroParcela: 4,
        quantidadeParcelas: 6
      })]
    }));
    expect(await screen.findByText(/1 lançamento\(s\) criado\(s\)/i)).toBeInTheDocument();
  });

  it('não chama a IA quando o arquivo já traz o vencimento da fatura e mostra a coluna de vencimento', async () => {
    vi.mocked(financeiroApi.faturas.importar.preview).mockResolvedValue({
      itens: [{ ...mockPreviewNovos[0], dataVencimentoFatura: '2026-09-20', numeroParcela: 4, quantidadeParcelas: 6 }],
      valorTotal: 150, totalItens: 1, avisoFormato: null
    });
    render(<ImportarFaturaPage />);
    await waitFor(() => expect(cadastrosApi.cartoes.listar).toHaveBeenCalled());
    await selecionar('Cartão', 'Nubank •••• 1234');
    await uploadFile(new File(['%PDF'], 'bradesco.pdf', { type: 'application/pdf' }));

    await screen.findByText('Supermercado Extra');
    expect(screen.getByText('Vencimento da fatura')).toBeInTheDocument();
    expect(agenteApi.categorizar).not.toHaveBeenCalled();
  });

  it('categoriza com a IA quando o arquivo não traz vencimento', async () => {
    vi.mocked(financeiroApi.faturas.importar.preview).mockResolvedValue({
      itens: mockPreviewNovos, valorTotal: 190, totalItens: 2, avisoFormato: null
    });
    render(<ImportarFaturaPage />);
    await waitFor(() => expect(cadastrosApi.cartoes.listar).toHaveBeenCalled());
    await selecionar('Cartão', 'Nubank •••• 1234');
    await uploadFile(new File(['a;b'], 'fatura.csv', { type: 'text/csv' }));

    await waitFor(() => expect(agenteApi.categorizar).toHaveBeenCalledWith(['Supermercado Extra', 'Farmácia']));
  });

  it('avisa quando cartões e pessoas não carregam, em vez de falhar em silêncio', async () => {
    vi.mocked(cadastrosApi.cartoes.listar).mockRejectedValue(new Error('offline'));
    render(<ImportarFaturaPage />);

    expect(await screen.findByText(/Não foi possível carregar cartões e pessoas/i)).toBeInTheDocument();
  });
});
