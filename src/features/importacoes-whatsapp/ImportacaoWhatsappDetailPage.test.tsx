import { AxiosError } from 'axios';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { ImportacaoWhatsappDetailPage } from './ImportacaoWhatsappDetailPage';
import { cadastrosApi } from '../../services/http/cadastros-api';
import { importacoesWhatsappApi } from '../../services/http/importacoes-whatsapp-api';
import { selectDateInDateInput } from '../../test/date-input';
import { emptyPage, makeImportacao, makeItem } from './test-fixtures';

vi.mock('../../services/http/importacoes-whatsapp-api', () => ({
  importacoesWhatsappApi: {
    listar: vi.fn(),
    obterPorId: vi.fn(),
    reprocessar: vi.fn(),
    aprovarImportacao: vi.fn(),
    completarFechamentoFatura: vi.fn(),
    reabrirImportacao: vi.fn(),
    confirmarItem: vi.fn(),
    rejeitarItem: vi.fn(),
    baixarDocumento: vi.fn()
  }
}));

vi.mock('../../store/notification-store', () => ({ notify: vi.fn() }));
import { notify } from '../../store/notification-store';

vi.mock('../../services/http/cadastros-api', () => ({
  cadastrosApi: {
    pessoas: {
      listar: vi.fn()
    },
    cartoes: {
      listar: vi.fn()
    },
    contasGerenciais: {
      listar: vi.fn()
    }
  }
}));

function renderPage(importacaoId: string) {
  return render(
    <MemoryRouter initialEntries={[`/importacoes-whatsapp/${importacaoId}`]}>
      <Routes>
        <Route path="/importacoes-whatsapp/:id" element={<ImportacaoWhatsappDetailPage />} />
      </Routes>
    </MemoryRouter>
  );
}

describe('ImportacaoWhatsappDetailPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(cadastrosApi.contasGerenciais.listar).mockResolvedValue(emptyPage() as never);
    vi.mocked(cadastrosApi.pessoas.listar).mockResolvedValue(emptyPage() as never);
    vi.mocked(cadastrosApi.cartoes.listar).mockResolvedValue(emptyPage() as never);
  });

  it('digitar a observação não re-parseia os payloads e o texto vai para a confirmação (PERF-05)', async () => {
    vi.mocked(importacoesWhatsappApi.obterPorId).mockResolvedValue(
      makeImportacao({
        itens: Array.from({ length: 5 }, (_, index) =>
          makeItem({
            id: `item-${index}`,
            tipoSugestaoCodigo: 'MOVIMENTACAO',
            tipoSugestaoNome: 'Movimentação',
            payloadSugeridoJson: `{"descricao":"Compra ${index}","valor":${index + 1}}`
          })
        )
      })
    );
    vi.mocked(importacoesWhatsappApi.confirmarItem).mockResolvedValue(makeImportacao());

    renderPage('iw1');
    const observacao = (await screen.findAllByPlaceholderText('Adicionar observação interna'))[0]!;

    const parseSpy = vi.spyOn(JSON, 'parse');
    await userEvent.type(observacao, 'Nota longa');
    expect(parseSpy).not.toHaveBeenCalled();
    parseSpy.mockRestore();

    await userEvent.click(screen.getAllByRole('button', { name: 'Confirmar' })[0]!);
    await waitFor(() =>
      expect(importacoesWhatsappApi.confirmarItem).toHaveBeenCalledWith('item-0', expect.objectContaining({ observacao: 'Nota longa' }))
    );
  });

  it('confirma em lote os itens prontos e mostra o erro na própria linha (UX-W-23)', async () => {
    const itens = Array.from({ length: 3 }, (_, index) =>
      makeItem({ id: `lote-${index}`, tipoSugestaoCodigo: 'MOVIMENTACAO', tipoSugestaoNome: 'Movimentação',
        payloadSugeridoJson: `{"descricao":"Compra ${index}","valor":${index + 1}}` }));
    vi.mocked(importacoesWhatsappApi.obterPorId).mockResolvedValue(makeImportacao({ itens }));
    vi.mocked(importacoesWhatsappApi.confirmarItem).mockImplementation(async (id: string) => {
      if (id === 'lote-1') throw new AxiosError('Item já revisado por outra pessoa.');
      return makeImportacao({ itens });
    });

    renderPage('iw1');
    await userEvent.click(await screen.findByRole('button', { name: 'Confirmar prontos (3)' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Confirmar 3 itens' }));
    await waitFor(() => expect(importacoesWhatsappApi.confirmarItem).toHaveBeenCalledTimes(3));
    expect((await screen.findAllByRole('alert')).some((el) => el.textContent?.includes('Item já revisado'))).toBe(true);
  });

  it('pede confirmação antes de reprocessar com IA (UX-W-23)', async () => {
    vi.mocked(importacoesWhatsappApi.obterPorId).mockResolvedValue(makeImportacao());
    renderPage('iw1');
    await userEvent.click(await screen.findByRole('button', { name: /Reprocessar IA/ }));
    expect(await screen.findByRole('dialog', { name: 'Reprocessar com IA?' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
    expect(importacoesWhatsappApi.reprocessar).not.toHaveBeenCalled();
  });

  it('loads detail, pre-fills prediction, confirms an item, approves and reopens the import', async () => {
    vi.mocked(importacoesWhatsappApi.obterPorId).mockResolvedValue(makeImportacao({
      id: 'iw1',
      tipoOrigemCodigo: 'TEXTO',
      tipoOrigemNome: 'Texto',
      remetente: '5511988887777',
      textoBruto: 'Compra cartão mercado 120,50',
      nomeArquivo: null,
      caminhoArquivo: null,
      mimeType: null,
      confiancaExtracao: 0.91,
      recebidoEmUtc: '2026-04-05T12:00:00Z',
      processadoEmUtc: '2026-04-05T12:01:00Z',
      itens: [
        makeItem({
          id: 'item1',
          importacaoWhatsappId: 'iw1',
          payloadSugeridoJson:
            '{"descricao":"Mercado","valor":120.5,"dataIdentificada":"2026-04-05","dataVencimento":"2026-04-13","tipoMovimentacaoSugerido":"Saida","emissor":"NUBANK","cartaoFinal":"4835","portador":"Cliente Exemplo"}',
          statusPrevisaoCodigo: 'PREVISTO',
          statusPrevisaoNome: 'Previsto',
          predicao: {
            contaGerencialId: 'cg1',
            contaGerencialDescricao: 'Supermercado',
            pagadorId: 'p1',
            pagadorNome: 'Pessoa Reembolsável',
            descricaoAjustada: 'Mercado da família',
            gerarContaReceber: true,
            marcarComoRecorrente: true,
            quantidadeOcorrencias: 3,
            confiancaHistorico: 0.75
          }
        }),
        makeItem({
          id: 'item-confirmado',
          importacaoWhatsappId: 'iw1',
          payloadSugeridoJson:
            '{"descricao":"Farmacia","valor":80,"dataIdentificada":"2026-04-06","tipoMovimentacaoSugerido":"Saida"}',
          statusCodigo: 'CONFIRMADO',
          statusNome: 'Confirmado',
          confirmadoEmUtc: '2026-04-05T12:04:00Z'
        }),
        makeItem({
          id: 'item-rejeitado',
          importacaoWhatsappId: 'iw1',
          payloadSugeridoJson:
            '{"descricao":"Duplicado","valor":20,"dataIdentificada":"2026-04-07","tipoMovimentacaoSugerido":"Saida"}',
          statusCodigo: 'REJEITADO',
          statusNome: 'Rejeitado',
          observacao: 'Duplicado',
          rejeitadoEmUtc: '2026-04-05T12:03:00Z'
        })
      ]
    }));
    vi.mocked(cadastrosApi.contasGerenciais.listar).mockResolvedValue({
      items: [
        {
          id: 'cg1',
          codigo: 'DESP.MERC',
          descricao: 'Supermercado',
          tipo: 'Despesa',
          contaPaiId: null,
          contaPaiDescricao: null,
          ativo: true,
          aceitaLancamentos: true,
          ehPadraoRecebimentoFaturaCartao: false
        }
      ],
      page: 1,
      pageSize: 200,
      totalItems: 1,
      totalPages: 1
    } as never);
    vi.mocked(cadastrosApi.cartoes.listar).mockResolvedValue({
      items: [
        {
          id: 'card1',
          nome: 'Nubank Ultravioleta',
          bandeira: 'Mastercard',
          numeroFinal: '4835',
          diaFechamentoFatura: 6,
          diaVencimentoFatura: 13,
          contaBancariaPagamentoPadraoId: null,
          limiteCredito: 10000,
          usaLimiteCompartilhado: false,
          limiteEfetivo: 10000,
          limiteComprometido: 0,
          limiteDisponivel: 10000,
          ativo: true,
          icone: null,
          cor: null
        }
      ],
      page: 1,
      pageSize: 200,
      totalItems: 1,
      totalPages: 1
    } as never);
    vi.mocked(cadastrosApi.pessoas.listar).mockResolvedValue({
      items: [
        {
          id: 'p-nubank',
          nome: 'Nubank',
          tipoPessoa: 'Juridica',
          cpfCnpj: null,
          email: null,
          telefone: null,
          ativo: true
        },
        {
          id: 'p1',
          nome: 'Pessoa Reembolsável',
          tipoPessoa: 'Fisica',
          cpfCnpj: null,
          email: null,
          telefone: null,
          ativo: true
        }
      ],
      page: 1,
      pageSize: 200,
      totalItems: 2,
      totalPages: 1
    } as never);
    vi.mocked(importacoesWhatsappApi.confirmarItem).mockResolvedValue(makeImportacao({
      id: 'iw1',
      tipoOrigemCodigo: 'TEXTO',
      tipoOrigemNome: 'Texto',
      remetente: '5511988887777',
      textoBruto: 'Compra cartão mercado 120,50',
      nomeArquivo: null,
      caminhoArquivo: null,
      mimeType: null,
      confiancaExtracao: 0.91,
      recebidoEmUtc: '2026-04-05T12:00:00Z',
      processadoEmUtc: '2026-04-05T12:01:00Z',
      itens: [
        makeItem({
          id: 'item1',
          importacaoWhatsappId: 'iw1',
          payloadSugeridoJson:
            '{"descricao":"Mercado","valor":120.5,"dataIdentificada":"2026-04-05","dataVencimento":"2026-04-13","tipoMovimentacaoSugerido":"Saida","emissor":"NUBANK","cartaoFinal":"4835","portador":"Cliente Exemplo"}',
          statusCodigo: 'CONFIRMADO',
          statusNome: 'Confirmado',
          descricaoAjustada: 'Mercado da família',
          marcarComoRecorrente: true,
          contaGerencialId: 'cg1',
          contaGerencialDescricao: 'Supermercado',
          pagadorId: 'p1',
          pagadorNome: 'Pessoa Reembolsável',
          contaReceberId: 'cr1',
          statusPrevisaoCodigo: 'PREVISTO',
          statusPrevisaoNome: 'Previsto',
          observacao: 'Compra para terceiro',
          confirmadoEmUtc: '2026-04-05T12:05:00Z'
        })
      ]
    }));
    vi.mocked(importacoesWhatsappApi.aprovarImportacao).mockResolvedValue(makeImportacao({
      id: 'iw1',
      tipoOrigemCodigo: 'TEXTO',
      tipoOrigemNome: 'Texto',
      remetente: '5511988887777',
      textoBruto: 'Compra cartão mercado 120,50',
      nomeArquivo: null,
      caminhoArquivo: null,
      mimeType: null,
      statusCodigo: 'CONFIRMADO',
      statusNome: 'Confirmado',
      confiancaExtracao: 0.91,
      recebidoEmUtc: '2026-04-05T12:00:00Z',
      processadoEmUtc: '2026-04-05T12:01:00Z',
      confirmadoEmUtc: '2026-04-05T12:06:00Z',
      itens: [
        makeItem({
          id: 'item1',
          importacaoWhatsappId: 'iw1',
          payloadSugeridoJson:
            '{"descricao":"Mercado","valor":120.5,"dataIdentificada":"2026-04-05","dataVencimento":"2026-04-13","tipoMovimentacaoSugerido":"Saida","emissor":"NUBANK","cartaoFinal":"4835","portador":"Cliente Exemplo"}',
          statusCodigo: 'CONFIRMADO',
          statusNome: 'Confirmado',
          descricaoAjustada: 'Mercado da família',
          marcarComoRecorrente: true,
          contaGerencialId: 'cg1',
          contaGerencialDescricao: 'Supermercado',
          pagadorId: 'p1',
          pagadorNome: 'Pessoa Reembolsável',
          contaReceberId: 'cr1',
          statusPrevisaoCodigo: 'PREVISTO',
          statusPrevisaoNome: 'Previsto',
          observacao: 'Compra para terceiro',
          confirmadoEmUtc: '2026-04-05T12:05:00Z'
        })
      ]
    }));
    vi.mocked(importacoesWhatsappApi.reabrirImportacao).mockResolvedValue(makeImportacao({
      id: 'iw1',
      tipoOrigemCodigo: 'TEXTO',
      tipoOrigemNome: 'Texto',
      remetente: '5511988887777',
      textoBruto: 'Compra cartão mercado 120,50',
      nomeArquivo: null,
      caminhoArquivo: null,
      mimeType: null,
      confiancaExtracao: 0.91,
      recebidoEmUtc: '2026-04-05T12:00:00Z',
      processadoEmUtc: '2026-04-05T12:01:00Z',
      itens: [
        makeItem({
          id: 'item1',
          importacaoWhatsappId: 'iw1',
          payloadSugeridoJson:
            '{"descricao":"Mercado","valor":120.5,"dataIdentificada":"2026-04-05","dataVencimento":"2026-04-13","tipoMovimentacaoSugerido":"Saida","emissor":"NUBANK","cartaoFinal":"4835","portador":"Cliente Exemplo"}',
          statusCodigo: 'CONFIRMADO',
          statusNome: 'Confirmado',
          descricaoAjustada: 'Mercado da família',
          marcarComoRecorrente: true,
          contaGerencialId: 'cg1',
          contaGerencialDescricao: 'Supermercado',
          pagadorId: 'p1',
          pagadorNome: 'Pessoa Reembolsável',
          contaReceberId: 'cr1',
          statusPrevisaoCodigo: 'PREVISTO',
          statusPrevisaoNome: 'Previsto',
          observacao: 'Compra para terceiro',
          confirmadoEmUtc: '2026-04-05T12:05:00Z'
        })
      ]
    }));
    vi.mocked(importacoesWhatsappApi.reprocessar).mockResolvedValue(makeImportacao({
      id: 'iw1',
      tipoOrigemCodigo: 'TEXTO',
      tipoOrigemNome: 'Texto',
      remetente: '5511988887777',
      textoBruto: 'Compra cartão mercado 120,50',
      nomeArquivo: null,
      caminhoArquivo: null,
      mimeType: null,
      confiancaExtracao: 0.9,
      recebidoEmUtc: '2026-04-05T12:00:00Z',
      processadoEmUtc: '2026-04-05T12:06:00Z',
      itens: [
        makeItem({
          id: 'item2',
          importacaoWhatsappId: 'iw1',
          payloadSugeridoJson:
            '{"descricao":"Mercado","valor":120.5,"dataIdentificada":"2026-04-05","dataVencimento":"2026-04-13","tipoMovimentacaoSugerido":"Saida","emissor":"NUBANK","cartaoFinal":"4835","portador":"Cliente Exemplo"}',
          statusPrevisaoCodigo: 'NAO_PREVISTO',
          statusPrevisaoNome: 'Não previsto'
        })
      ]
    }));

    renderPage('iw1');

    expect((await screen.findAllByText((content) => content.includes('5511988887777'))).length).toBeGreaterThan(0);
    expect(screen.getAllByText('Sugerido').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Confirmado').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Rejeitado').length).toBeGreaterThan(0);
    expect(screen.getAllByText('R$80,00').length).toBeGreaterThan(0);
    expect(screen.getAllByText('R$20,00').length).toBeGreaterThan(0);
    expect(screen.getByText('Mercado da família')).toBeInTheDocument();
    expect(screen.getByText('Original: Mercado')).toBeInTheDocument();
    expect(screen.getAllByText('R$120,50').length).toBeGreaterThan(0);
    expect(screen.getByText('Histórico')).toBeInTheDocument();
    expect(screen.getByText(/Confiança 75%/i)).toBeInTheDocument();
    expect(screen.getAllByText('Previsto').length).toBeGreaterThan(0);
    expect(screen.getAllByRole('combobox').length).toBeGreaterThanOrEqual(2);
    expect(screen.getByTestId('conta-gerencial-select-item1')).toBeInTheDocument();
    expect(screen.getAllByRole('checkbox', { name: 'A receber' }).at(0)).toBeChecked();
    expect(screen.getByDisplayValue('Mercado da família')).toBeInTheDocument();
    expect(screen.getAllByRole('checkbox', { name: 'Recorrente' }).at(0)).toBeChecked();

    await userEvent.click(screen.getAllByRole('button', { name: 'Ver payload bruto' }).at(0)!);
    expect(await screen.findByText('Payload bruto do item')).toBeInTheDocument();

    await userEvent.type(screen.getAllByPlaceholderText('Adicionar observação interna').at(0)!, 'Compra para terceiro');
    await userEvent.click(screen.getAllByRole('button', { name: 'Confirmar' }).at(0)!);

    await waitFor(() =>
      expect(importacoesWhatsappApi.confirmarItem).toHaveBeenCalledWith('item1', {
        observacao: 'Compra para terceiro',
        descricaoAjustada: 'Mercado da família',
        contaGerencialId: 'cg1',
        pagadorId: 'p1',
        dataVencimentoContaReceber: null,
        gerarContaReceber: true,
        marcarComoRecorrente: true
      })
    );

    expect(screen.getByRole('button', { name: 'Aprovar importação' })).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Aprovar importação' }));
    await waitFor(() =>
      expect(importacoesWhatsappApi.aprovarImportacao).toHaveBeenCalledWith('iw1', {
        recebedorFaturaId: 'p-nubank',
        pagadorFaturaId: 'p1',
        cartaoIds: ['card1']
      })
    );
    expect((await screen.findAllByText('Confirmado')).length).toBeGreaterThan(0);
    expect(screen.getByText('Conta a receber gerada')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Reabrir para edição' })).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Reabrir para edição' }));
    expect(importacoesWhatsappApi.reabrirImportacao).not.toHaveBeenCalled();
    await userEvent.click(await screen.findByRole('button', { name: 'Reabrir' }));
    await waitFor(() => expect(importacoesWhatsappApi.reabrirImportacao).toHaveBeenCalledWith('iw1'));
    expect((await screen.findAllByText('Pendente revisão')).length).toBeGreaterThan(0);

    expect(screen.getAllByText('Confirmado').length).toBeGreaterThan(0);
    expect(screen.getAllByRole('checkbox', { name: 'A receber' }).at(0)).toBeChecked();
    expect(screen.getAllByRole('checkbox', { name: 'Recorrente' }).at(0)).toBeChecked();
    expect(screen.getByDisplayValue('Compra para terceiro')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: /Reprocessar IA/ }));
    await userEvent.click(await screen.findByRole('button', { name: 'Reprocessar' }));

    await waitFor(() => expect(importacoesWhatsappApi.reprocessar).toHaveBeenCalledWith('iw1'));
    expect((await screen.findAllByText('Pendente revisão')).length).toBeGreaterThan(0);
  }, 90000);

  it('shows automatic suggestion label when prediction comes from heuristics without history', async () => {
    vi.mocked(importacoesWhatsappApi.obterPorId).mockResolvedValue(makeImportacao({
      id: 'iw-heuristica',
      remetente: 'nubank-modelo',
      nomeArquivo: 'fatura.pdf',
      caminhoArquivo: 'importacoes/fatura.pdf',
      confiancaExtracao: 0.94,
      recebidoEmUtc: '2026-04-09T12:00:00Z',
      processadoEmUtc: '2026-04-09T12:01:00Z',
      itens: [
        makeItem({
          id: 'item-heuristica',
          importacaoWhatsappId: 'iw-heuristica',
          payloadSugeridoJson:
            '{"descricao":"Superkit Supermercado","valor":86.85,"dataIdentificada":"2026-04-03","dataVencimento":"2026-04-13","tipoMovimentacaoSugerido":"Saida"}',
          statusPrevisaoCodigo: 'NAO_PREVISTO',
          statusPrevisaoNome: 'Não previsto',
          predicao: {
            contaGerencialId: 'cg1',
            contaGerencialDescricao: 'Supermercado',
            pagadorId: 'p1',
            pagadorNome: 'Matheus',
            descricaoAjustada: null,
            gerarContaReceber: false,
            marcarComoRecorrente: false,
            quantidadeOcorrencias: 0,
            confiancaHistorico: 0.67
          }
        })
      ]
    }));

    renderPage('iw-heuristica');

    expect(await screen.findByText('Sugestão automática')).toBeInTheDocument();
    expect(screen.getByText(/Confiança 67%/i)).toBeInTheDocument();
  });

  it('locks reviewed items after approval and allows editing again after reopen', async () => {
    vi.mocked(importacoesWhatsappApi.obterPorId).mockResolvedValue(makeImportacao({
      id: 'iw2',
      tipoOrigemCodigo: 'TEXTO',
      tipoOrigemNome: 'Texto',
      remetente: '5511999990000',
      textoBruto: 'Extrato pix cliente 80,00',
      nomeArquivo: null,
      caminhoArquivo: null,
      mimeType: null,
      statusCodigo: 'CONFIRMADO',
      statusNome: 'Confirmado',
      confiancaExtracao: 0.92,
      recebidoEmUtc: '2026-04-05T12:00:00Z',
      processadoEmUtc: '2026-04-05T12:01:00Z',
      confirmadoEmUtc: '2026-04-05T12:05:00Z',
      itens: [
        makeItem({
          id: 'item-extrato',
          importacaoWhatsappId: 'iw2',
          tipoSugestaoCodigo: 'ITEM_EXTRATO',
          tipoSugestaoNome: 'Item de extrato',
          payloadSugeridoJson:
            '{"descricao":"PIX recebido cliente","valor":80,"dataIdentificada":"2026-04-08","tipoMovimentacaoSugerido":"Entrada"}',
          statusCodigo: 'CONFIRMADO',
          statusNome: 'Confirmado',
          observacao: 'Primeira revisão',
          confirmadoEmUtc: '2026-04-05T12:05:00Z'
        })
      ]
    }));
    vi.mocked(importacoesWhatsappApi.reabrirImportacao).mockResolvedValue(makeImportacao({
      id: 'iw2',
      tipoOrigemCodigo: 'TEXTO',
      tipoOrigemNome: 'Texto',
      remetente: '5511999990000',
      textoBruto: 'Extrato pix cliente 80,00',
      nomeArquivo: null,
      caminhoArquivo: null,
      mimeType: null,
      confiancaExtracao: 0.92,
      recebidoEmUtc: '2026-04-05T12:00:00Z',
      processadoEmUtc: '2026-04-05T12:01:00Z',
      itens: [
        makeItem({
          id: 'item-extrato',
          importacaoWhatsappId: 'iw2',
          tipoSugestaoCodigo: 'ITEM_EXTRATO',
          tipoSugestaoNome: 'Item de extrato',
          payloadSugeridoJson:
            '{"descricao":"PIX recebido cliente","valor":80,"dataIdentificada":"2026-04-08","tipoMovimentacaoSugerido":"Entrada"}',
          statusCodigo: 'CONFIRMADO',
          statusNome: 'Confirmado',
          observacao: 'Primeira revisão',
          confirmadoEmUtc: '2026-04-05T12:02:00Z'
        })
      ]
    }));

    renderPage('iw2');

    expect((await screen.findAllByText('Confirmado')).length).toBeGreaterThan(0);
    expect(screen.queryByPlaceholderText('Adicionar observação interna')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Reabrir para edição' })).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Reabrir para edição' }));
    expect(importacoesWhatsappApi.reabrirImportacao).not.toHaveBeenCalled();
    await userEvent.click(await screen.findByRole('button', { name: 'Reabrir' }));

    await waitFor(() => expect(importacoesWhatsappApi.reabrirImportacao).toHaveBeenCalledWith('iw2'));
    expect(await screen.findByPlaceholderText('Adicionar observação interna')).toBeInTheDocument();
    expect(screen.getAllByText('Confirmado').length).toBeGreaterThan(0);
    expect(screen.getByRole('button', { name: 'Confirmar' })).toBeInTheDocument();
  });

  it('auto-fills the responsible from the selected managerial account default', async () => {
    vi.mocked(importacoesWhatsappApi.obterPorId).mockResolvedValue(makeImportacao({
      id: 'iw3',
      remetente: 'bradesco-modelo',
      textoBruto: 'Compra cartao restaurante 89,90',
      nomeArquivo: 'fatura.pdf',
      caminhoArquivo: 'importacoes/fatura.pdf',
      confiancaExtracao: 0.94,
      recebidoEmUtc: '2026-04-05T12:00:00Z',
      processadoEmUtc: '2026-04-05T12:01:00Z',
      itens: [
        makeItem({
          id: 'item-autofill',
          importacaoWhatsappId: 'iw3',
          payloadSugeridoJson:
            '{"descricao":"Restaurante","valor":89.9,"dataIdentificada":"2026-04-05","tipoMovimentacaoSugerido":"Saida"}'
        })
      ]
    }));
    vi.mocked(cadastrosApi.contasGerenciais.listar).mockResolvedValue({
      items: [
        {
          id: 'cg-rest',
          codigo: 'DES.02.02',
          descricao: 'Restaurantes',
          tipo: 'Despesa',
          contaPaiId: 'cg-alim',
          contaPaiDescricao: 'Alimentação',
          ativo: true,
          aceitaLancamentos: true,
          ehPadraoRecebimentoFaturaCartao: false,
          membroPadraoId: 'p2',
          responsavelPadraoNome: 'Michelle'
        }
      ],
      page: 1,
      pageSize: 200,
      totalItems: 1,
      totalPages: 1
    } as never);
    vi.mocked(cadastrosApi.pessoas.listar).mockResolvedValue({
      items: [
        {
          id: 'p1',
          nome: 'Matheus',
          tipoPessoa: 'Fisica',
          cpfCnpj: null,
          email: null,
          telefone: null,
          ativo: true
        },
        {
          id: 'p2',
          nome: 'Michelle',
          tipoPessoa: 'Fisica',
          cpfCnpj: null,
          email: null,
          telefone: null,
          ativo: true
        }
      ],
      page: 1,
      pageSize: 200,
      totalItems: 2,
      totalPages: 1
    } as never);
    vi.mocked(importacoesWhatsappApi.confirmarItem).mockResolvedValue(makeImportacao({
      id: 'iw3',
      remetente: 'bradesco-modelo',
      textoBruto: 'Compra cartao restaurante 89,90',
      nomeArquivo: 'fatura.pdf',
      caminhoArquivo: 'importacoes/fatura.pdf',
      confiancaExtracao: 0.94,
      recebidoEmUtc: '2026-04-05T12:00:00Z',
      processadoEmUtc: '2026-04-05T12:01:00Z',
      itens: [
        makeItem({
          id: 'item-autofill',
          importacaoWhatsappId: 'iw3',
          payloadSugeridoJson:
            '{"descricao":"Restaurante","valor":89.9,"dataIdentificada":"2026-04-05","tipoMovimentacaoSugerido":"Saida"}',
          statusCodigo: 'CONFIRMADO',
          statusNome: 'Confirmado',
          descricaoAjustada: 'Restaurante',
          contaGerencialId: 'cg-rest',
          contaGerencialDescricao: 'Restaurantes',
          pagadorId: 'p2',
          pagadorNome: 'Michelle',
          confirmadoEmUtc: '2026-04-05T12:02:00Z'
        })
      ]
    }));

    renderPage('iw3');

    const contaGerencialSelect = await screen.findByTestId('conta-gerencial-select-item-autofill');
    await userEvent.click(contaGerencialSelect);
    await userEvent.click(await screen.findByText('DES.02.02 - Restaurantes'));
    await userEvent.click(screen.getByRole('button', { name: 'Confirmar' }));

    await waitFor(() =>
      expect(importacoesWhatsappApi.confirmarItem).toHaveBeenCalledWith('item-autofill', {
        observacao: null,
        descricaoAjustada: 'Restaurante',
        contaGerencialId: 'cg-rest',
        pagadorId: 'p2',
        dataVencimentoContaReceber: null,
        gerarContaReceber: false,
        marcarComoRecorrente: false
      })
    );
  });

  it('requires a manual receivable due date when the invoice payload does not provide one', async () => {
    vi.mocked(importacoesWhatsappApi.obterPorId).mockResolvedValue(makeImportacao({
      id: 'iw4',
      remetente: 'bradesco-modelo',
      nomeArquivo: 'extrato-bradesco.pdf',
      caminhoArquivo: 'importacoes/extrato-bradesco.pdf',
      confiancaExtracao: 0.93,
      recebidoEmUtc: '2026-04-09T07:00:00Z',
      processadoEmUtc: '2026-04-09T07:01:00Z',
      itens: [
        makeItem({
          id: 'item-bradesco',
          importacaoWhatsappId: 'iw4',
          payloadSugeridoJson:
            '{"descricao":"ZP *STUDIO CO46667 1/10","valor":430,"dataIdentificada":"2026-03-24","tipoMovimentacaoSugerido":"Saida","emissor":"BRADESCO","cartaoFinal":"2892","portador":"MICHELLE R MACEDO"}'
        })
      ]
    }));
    vi.mocked(cadastrosApi.contasGerenciais.listar).mockResolvedValue({
      items: [
        {
          id: 'cg-familia',
          codigo: 'DES.11.03',
          descricao: 'Compras para amigos e família',
          tipo: 'Despesa',
          contaPaiId: 'cg-base',
          contaPaiDescricao: 'Despesas',
          ativo: true,
          aceitaLancamentos: true,
          ehPadraoRecebimentoFaturaCartao: false
        }
      ],
      page: 1,
      pageSize: 200,
      totalItems: 1,
      totalPages: 1
    } as never);
    vi.mocked(cadastrosApi.pessoas.listar).mockResolvedValue({
      items: [
        {
          id: 'p-mirce',
          nome: 'Mirce',
          tipoPessoa: 'Fisica',
          cpfCnpj: null,
          email: null,
          telefone: null,
          ativo: true
        }
      ],
      page: 1,
      pageSize: 200,
      totalItems: 1,
      totalPages: 1
    } as never);
    vi.mocked(importacoesWhatsappApi.confirmarItem).mockResolvedValue(makeImportacao({
      id: 'iw4',
      remetente: 'bradesco-modelo',
      nomeArquivo: 'extrato-bradesco.pdf',
      caminhoArquivo: 'importacoes/extrato-bradesco.pdf',
      confiancaExtracao: 0.93,
      recebidoEmUtc: '2026-04-09T07:00:00Z',
      processadoEmUtc: '2026-04-09T07:01:00Z',
      itens: [
        makeItem({
          id: 'item-bradesco',
          importacaoWhatsappId: 'iw4',
          payloadSugeridoJson:
            '{"descricao":"ZP *STUDIO CO46667 1/10","valor":430,"dataIdentificada":"2026-03-24","tipoMovimentacaoSugerido":"Saida","emissor":"BRADESCO","cartaoFinal":"2892","portador":"MICHELLE R MACEDO"}',
          statusCodigo: 'CONFIRMADO',
          statusNome: 'Confirmado',
          descricaoAjustada: 'Mirce - ZP Studio 1/10',
          contaGerencialId: 'cg-familia',
          contaGerencialDescricao: 'Compras para amigos e família',
          pagadorId: 'p-mirce',
          pagadorNome: 'Mirce',
          contaReceberId: 'cr-manual',
          confirmadoEmUtc: '2026-04-09T07:02:00Z'
        })
      ]
    }));

    renderPage('iw4');

    await screen.findByText('ZP *STUDIO CO46667 1/10');
    await userEvent.click(screen.getByTestId('conta-gerencial-select-item-bradesco'));
    await userEvent.click(await screen.findByText('DES.11.03 - Compras para amigos e família'));
    await userEvent.click(screen.getByTestId('pagador-select-item-bradesco'));
    await userEvent.click(await screen.findByText('Mirce'));
    await userEvent.click(screen.getByRole('checkbox', { name: 'A receber' }));

    const confirmButton = screen.getByRole('button', { name: 'Confirmar' });
    expect(confirmButton).toBeDisabled();

    await selectDateInDateInput('Vencimento do receber item-bradesco', '2026-04-13');
    expect(confirmButton).toBeEnabled();

    await userEvent.click(confirmButton);

    await waitFor(() =>
      expect(importacoesWhatsappApi.confirmarItem).toHaveBeenCalledWith('item-bradesco', {
        observacao: null,
        descricaoAjustada: 'ZP *STUDIO CO46667 1/10',
        contaGerencialId: 'cg-familia',
        pagadorId: 'p-mirce',
        dataVencimentoContaReceber: '2026-04-13',
        gerarContaReceber: true,
        marcarComoRecorrente: false
      })
    );
  });

  it('shows the backend field validation message when receivable due date is missing', async () => {
    vi.mocked(importacoesWhatsappApi.obterPorId).mockResolvedValue(makeImportacao({
      id: 'iw5',
      remetente: 'bradesco-modelo',
      nomeArquivo: 'extrato-bradesco.pdf',
      caminhoArquivo: 'importacoes/extrato-bradesco.pdf',
      confiancaExtracao: 0.93,
      recebidoEmUtc: '2026-04-09T07:00:00Z',
      processadoEmUtc: '2026-04-09T07:01:00Z',
      itens: [
        makeItem({
          id: 'item-erro',
          importacaoWhatsappId: 'iw5',
          payloadSugeridoJson:
            '{"descricao":"Compra para terceiro","valor":430,"dataIdentificada":"2026-03-24","tipoMovimentacaoSugerido":"Saida","emissor":"BRADESCO","cartaoFinal":"2892","portador":"MICHELLE R MACEDO"}'
        })
      ]
    }));
    vi.mocked(cadastrosApi.contasGerenciais.listar).mockResolvedValue({
      items: [
        {
          id: 'cg-familia',
          codigo: 'DES.11.03',
          descricao: 'Compras para amigos e família',
          tipo: 'Despesa',
          contaPaiId: 'cg-base',
          contaPaiDescricao: 'Despesas',
          ativo: true,
          aceitaLancamentos: true,
          ehPadraoRecebimentoFaturaCartao: false
        }
      ],
      page: 1,
      pageSize: 200,
      totalItems: 1,
      totalPages: 1
    } as never);
    vi.mocked(cadastrosApi.pessoas.listar).mockResolvedValue({
      items: [
        {
          id: 'p-mirce',
          nome: 'Mirce',
          tipoPessoa: 'Fisica',
          cpfCnpj: null,
          email: null,
          telefone: null,
          ativo: true
        }
      ],
      page: 1,
      pageSize: 200,
      totalItems: 1,
      totalPages: 1
    } as never);
    vi.mocked(importacoesWhatsappApi.confirmarItem).mockRejectedValue(
      new AxiosError('Bad request', '400', undefined, undefined, {
        data: {
          code: 'VALIDATION_ERROR',
          message: 'Um ou mais campos são inválidos.',
          errors: {
            DataVencimentoContaReceber: ['Informe o vencimento do receber quando o documento não trouxer o vencimento da fatura.']
          },
          traceId: 'trace-id'
        },
        status: 400,
        statusText: 'Bad Request',
        headers: {},
        config: {} as never
      })
    );

    renderPage('iw5');

    await screen.findByText('Compra para terceiro');
    await userEvent.click(screen.getByTestId('conta-gerencial-select-item-erro'));
    await userEvent.click(await screen.findByText('DES.11.03 - Compras para amigos e família'));
    await userEvent.click(screen.getByTestId('pagador-select-item-erro'));
    await userEvent.click(await screen.findByText('Mirce'));
    await userEvent.click(screen.getByRole('checkbox', { name: 'A receber' }));

    await selectDateInDateInput('Vencimento do receber item-erro', '2026-04-13');
    await userEvent.click(screen.getByRole('button', { name: 'Confirmar' }));

    expect(
      await screen.findByText('Informe o vencimento do receber quando o documento não trouxer o vencimento da fatura.')
    ).toBeInTheDocument();
  });

  it('sorts review items by value through the value column', async () => {
    vi.mocked(importacoesWhatsappApi.obterPorId).mockResolvedValue(makeImportacao({
      id: 'iw6',
      remetente: 'bradesco-modelo',
      nomeArquivo: 'extrato-bradesco.pdf',
      caminhoArquivo: 'importacoes/extrato-bradesco.pdf',
      confiancaExtracao: 0.93,
      recebidoEmUtc: '2026-04-09T07:00:00Z',
      processadoEmUtc: '2026-04-09T07:01:00Z',
      itens: [
        makeItem({
          id: 'item-maior',
          importacaoWhatsappId: 'iw6',
          payloadSugeridoJson:
            '{"descricao":"Compra maior","valor":430,"dataIdentificada":"2026-03-24","tipoMovimentacaoSugerido":"Saida","emissor":"BRADESCO","cartaoFinal":"2892","portador":"MICHELLE R MACEDO"}'
        }),
        makeItem({
          id: 'item-menor',
          importacaoWhatsappId: 'iw6',
          payloadSugeridoJson:
            '{"descricao":"Compra menor","valor":58.48,"dataIdentificada":"2026-03-28","tipoMovimentacaoSugerido":"Saida","emissor":"BRADESCO","cartaoFinal":"2892","portador":"MICHELLE R MACEDO"}'
        })
      ]
    }));

    renderPage('iw6');

    await screen.findByText('Compra maior');
    let rows = Array.from(document.querySelectorAll('tbody tr'));
    expect(rows[0]?.textContent).toContain('Compra maior');

    // 1º clique: crescente (menor valor primeiro); 2º clique: decrescente.
    await userEvent.click(screen.getByRole('columnheader', { name: /Valor/i }));

    await waitFor(() => {
      rows = Array.from(document.querySelectorAll('tbody tr'));
      expect(rows[0]?.textContent).toContain('Compra menor');
    });

    await userEvent.click(screen.getByRole('columnheader', { name: /Valor/i }));

    await waitFor(() => {
      rows = Array.from(document.querySelectorAll('tbody tr'));
      expect(rows[0]?.textContent).toContain('Compra maior');
    });
  });

  it('allows completing invoice closure for a confirmed card import', async () => {
    vi.mocked(importacoesWhatsappApi.obterPorId).mockResolvedValue(makeImportacao({
      id: 'iw7',
      remetente: 'nubank-modelo',
      nomeArquivo: 'Nubank_2026-04-13.pdf',
      caminhoArquivo: 'importacoes/nubank.pdf',
      statusCodigo: 'CONFIRMADO',
      statusNome: 'Confirmado',
      confiancaExtracao: 0.93,
      recebidoEmUtc: '2026-04-09T07:00:00Z',
      processadoEmUtc: '2026-04-09T07:01:00Z',
      confirmadoEmUtc: '2026-04-09T07:10:00Z',
      possuiGeracaoFinanceira: false,
      itens: [
        makeItem({
          id: 'item-card',
          importacaoWhatsappId: 'iw7',
          payloadSugeridoJson:
            '{"descricao":"Petlove - Parcela 1/3","valor":218.56,"dataIdentificada":"2026-03-25","dataVencimento":"2026-04-13","tipoMovimentacaoSugerido":"Saida","emissor":"NUBANK","cartaoFinal":"8082","portador":"Michelle"}',
          statusCodigo: 'CONFIRMADO',
          statusNome: 'Confirmado',
          descricaoAjustada: 'Petlove - Parcela 1/3',
          contaGerencialId: 'cg1',
          contaGerencialDescricao: 'Pets',
          pagadorId: 'p1',
          pagadorNome: 'Michelle',
          confirmadoEmUtc: '2026-04-09T07:05:00Z'
        })
      ]
    }));
    vi.mocked(cadastrosApi.pessoas.listar).mockResolvedValue({
      items: [
        {
          id: 'p-nubank',
          nome: 'Nubank',
          tipoPessoa: 'Juridica',
          cpfCnpj: null,
          email: null,
          telefone: null,
          ativo: true
        },
        {
          id: 'p1',
          nome: 'Michelle',
          tipoPessoa: 'Fisica',
          cpfCnpj: null,
          email: null,
          telefone: null,
          ativo: true
        }
      ],
      page: 1,
      pageSize: 200,
      totalItems: 2,
      totalPages: 1
    } as never);
    vi.mocked(cadastrosApi.cartoes.listar).mockResolvedValue({
      items: [
        {
          id: 'card1',
          nome: 'Cartão Nubank',
          bandeira: 'Mastercard',
          numeroFinal: '8082',
          diaFechamentoFatura: 6,
          diaVencimentoFatura: 13,
          contaBancariaPagamentoPadraoId: null,
          limiteCredito: 8000,
          usaLimiteCompartilhado: false,
          limiteEfetivo: 8000,
          limiteComprometido: 0,
          limiteDisponivel: 8000,
          ativo: true
        }
      ],
      page: 1,
      pageSize: 200,
      totalItems: 1,
      totalPages: 1
    } as never);
    vi.mocked(importacoesWhatsappApi.completarFechamentoFatura).mockResolvedValue(makeImportacao({
      id: 'iw7',
      remetente: 'nubank-modelo',
      nomeArquivo: 'Nubank_2026-04-13.pdf',
      caminhoArquivo: 'importacoes/nubank.pdf',
      statusCodigo: 'CONFIRMADO',
      statusNome: 'Confirmado',
      confiancaExtracao: 0.93,
      recebidoEmUtc: '2026-04-09T07:00:00Z',
      processadoEmUtc: '2026-04-09T07:01:00Z',
      confirmadoEmUtc: '2026-04-09T07:10:00Z',
      possuiGeracaoFinanceira: true,
      itens: [
        makeItem({
          id: 'item-card',
          importacaoWhatsappId: 'iw7',
          payloadSugeridoJson:
            '{"descricao":"Petlove - Parcela 1/3","valor":218.56,"dataIdentificada":"2026-03-25","dataVencimento":"2026-04-13","tipoMovimentacaoSugerido":"Saida","emissor":"NUBANK","cartaoFinal":"8082","portador":"Michelle"}',
          statusCodigo: 'CONFIRMADO',
          statusNome: 'Confirmado',
          descricaoAjustada: 'Petlove - Parcela 1/3',
          contaGerencialId: 'cg1',
          contaGerencialDescricao: 'Pets',
          pagadorId: 'p1',
          pagadorNome: 'Michelle',
          confirmadoEmUtc: '2026-04-09T07:05:00Z'
        })
      ]
    }));

    renderPage('iw7');

    await screen.findByRole('button', { name: 'Completar fechamento da fatura' });
    await userEvent.click(screen.getByRole('button', { name: 'Completar fechamento da fatura' }));

    expect(importacoesWhatsappApi.completarFechamentoFatura).toHaveBeenCalledWith('iw7', {
      recebedorFaturaId: 'p-nubank',
      pagadorFaturaId: 'p1',
      cartaoIds: ['card1']
    });
    expect(await screen.findByText('Fechamento da fatura concluído. Reabra a importação para edição se precisar refazer a materialização.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Fechamento concluído/i })).toBeDisabled();
  });

  it('baixa o documento original quando há arquivo salvo (UX-W-23)', async () => {
    vi.mocked(importacoesWhatsappApi.obterPorId).mockResolvedValue(
      makeImportacao({ id: 'iw-doc', nomeArquivo: 'fatura.pdf', caminhoArquivo: 'importacoes/fatura.pdf' })
    );
    vi.mocked(importacoesWhatsappApi.baixarDocumento).mockResolvedValue(undefined);
    renderPage('iw-doc');
    await userEvent.click(await screen.findByRole('button', { name: 'Baixar original' }));
    await waitFor(() => expect(importacoesWhatsappApi.baixarDocumento).toHaveBeenCalledWith('iw-doc', 'fatura.pdf'));
    expect(notify).not.toHaveBeenCalled();
  });

  it('arquivo removido pela retenção vira aviso com a explicação do backend (UX-W-23)', async () => {
    vi.mocked(importacoesWhatsappApi.obterPorId).mockResolvedValue(
      makeImportacao({ id: 'iw-old', nomeArquivo: 'fatura.pdf', caminhoArquivo: 'importacoes/fatura.pdf' })
    );
    const mensagem = 'O documento desta importação não está mais disponível (arquivos são guardados por 90 dias).';
    vi.mocked(importacoesWhatsappApi.baixarDocumento).mockRejectedValue(
      new AxiosError('Request failed with status code 404', 'ERR_BAD_REQUEST', undefined, undefined, {
        status: 404, statusText: 'Not Found', headers: {}, config: {} as never, data: { message: mensagem }
      } as never)
    );
    renderPage('iw-old');
    await userEvent.click(await screen.findByRole('button', { name: 'Baixar original' }));
    await waitFor(() => expect(notify).toHaveBeenCalledWith('warning', 'Documento original indisponível', mensagem));
  });

  it('sem arquivo salvo não mostra "Baixar original" (UX-W-23)', async () => {
    vi.mocked(importacoesWhatsappApi.obterPorId).mockResolvedValue(makeImportacao({ id: 'iw-txt', caminhoArquivo: null }));
    renderPage('iw-txt');
    expect(await screen.findByText('Sem arquivo persistido')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Baixar original' })).not.toBeInTheDocument();
  });
});
