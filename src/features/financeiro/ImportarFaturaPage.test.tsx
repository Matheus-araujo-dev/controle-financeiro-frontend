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

  describe('possíveis duplicatas e fatura fechada (PR #266 do backend)', () => {
    const itensComAlerta = [
      { ...mockPreviewNovos[0] },
      { dataTransacao: '2026-06-11', descricao: 'Posto Shell', valor: 200, jaImportado: false, chaveImportacao: 'dup', possivelDuplicata: true, faturaFechada: false },
      { dataTransacao: '2026-05-02', descricao: 'Livraria', valor: 80, jaImportado: false, chaveImportacao: 'fech', possivelDuplicata: false, faturaFechada: true }
    ];

    async function abrirPrevia() {
      vi.mocked(financeiroApi.faturas.importar.preview).mockResolvedValue({
        itens: itensComAlerta, valorTotal: 430, totalItens: 3, avisoFormato: null
      });
      render(<ImportarFaturaPage />);
      await waitFor(() => expect(cadastrosApi.cartoes.listar).toHaveBeenCalled());
      await selecionar('Cartão', 'Nubank •••• 1234');
      await selecionar('Recebedor padrão', 'Mercado Extra');
      await uploadFile(new File(['a;b'], 'fatura.csv', { type: 'text/csv' }));
      await screen.findByText('Posto Shell');
    }

    it('marca duplicata (desmarcada) e fatura fechada (não importável), com avisos', async () => {
      await abrirPrevia();

      expect(screen.getByText('Possível duplicata')).toBeInTheDocument();
      expect(screen.getByText('Fatura fechada')).toBeInTheDocument();
      expect(screen.getByRole('checkbox', { name: 'Importar Supermercado Extra' })).toBeChecked();
      expect(screen.getByRole('checkbox', { name: 'Importar Posto Shell' })).not.toBeChecked();
      expect(screen.getByRole('checkbox', { name: 'Importar Livraria' })).toBeDisabled();
      expect(screen.getByText(/1 item\(ns\) batem com compras já lançadas/)).toBeInTheDocument();
      expect(screen.getByText(/1 item\(ns\) caem em fatura fechada ou paga/)).toBeInTheDocument();
      expect(screen.getByText('1 item(ns) selecionado(s)')).toBeInTheDocument();
      // A IA só categoriza itens importáveis
      await waitFor(() => expect(agenteApi.categorizar).toHaveBeenCalledWith(['Supermercado Extra', 'Posto Shell']));
    });

    it('sem marcar, não envia a duplicata; com "Importar mesmo assim", envia com importarMesmoSeDuplicata', async () => {
      await abrirPrevia();
      await userEvent.click(screen.getByRole('checkbox', { name: 'Importar mesmo assim' }));
      expect(screen.getByRole('checkbox', { name: 'Importar Posto Shell' })).toBeChecked();

      await userEvent.click(screen.getByRole('button', { name: /Importar 2 lançamento/i }));

      await waitFor(() => expect(financeiroApi.faturas.importar.confirmar).toHaveBeenCalled());
      const payload = vi.mocked(financeiroApi.faturas.importar.confirmar).mock.calls[0][0];
      expect(payload.itens.map(i => i.chaveImportacao)).toEqual(['key1', 'dup']);
      expect(payload.itens[0]).not.toHaveProperty('importarMesmoSeDuplicata');
      expect(payload.itens[1]).toEqual(expect.objectContaining({ importarMesmoSeDuplicata: true }));
    });

    it('mostra no resumo o que o servidor não importou e por quê', async () => {
      vi.mocked(financeiroApi.faturas.importar.confirmar).mockResolvedValue({
        contasCriadas: 1, contasDuplicadas: 2, contasPossivelmenteDuplicadas: 1, itensEmFaturaFechada: 3
      });
      await abrirPrevia();
      await userEvent.click(screen.getByRole('button', { name: /Importar 1 lançamento/i }));

      const resumo = await screen.findByRole('status', { name: 'Resultado da importação' });
      expect(resumo).toHaveTextContent('1 lançamento(s) criado(s).');
      expect(resumo).toHaveTextContent('2 ignorado(s) por já terem sido importados.');
      expect(resumo).toHaveTextContent('1 não importado(s) por possível duplicata');
      expect(resumo).toHaveTextContent('3 não importado(s) por cair em fatura fechada ou paga');
    });
  });

  it('avisa quando cartões e pessoas não carregam, em vez de falhar em silêncio', async () => {
    vi.mocked(cadastrosApi.cartoes.listar).mockRejectedValue(new Error('offline'));
    render(<ImportarFaturaPage />);

    expect(await screen.findByText(/Não foi possível carregar cartões e pessoas/i)).toBeInTheDocument();
  });
});
