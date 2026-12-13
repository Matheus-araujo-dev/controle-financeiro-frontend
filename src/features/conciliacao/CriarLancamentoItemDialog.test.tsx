import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { CriarLancamentoItemDialog } from './CriarLancamentoItemDialog';
import { cadastrosApi } from '../../services/http/cadastros-api';
import { conciliacoesApi } from '../../services/http/conciliacoes-api';
import type { ItemConciliacao } from '../../types/conciliacao';

vi.mock('../../services/http/conciliacoes-api', () => ({ conciliacoesApi: { criarLancamento: vi.fn() } }));
vi.mock('../../services/http/cadastros-api', () => ({
  cadastrosApi: {
    pessoas: { listar: vi.fn() },
    formasPagamento: { listar: vi.fn() },
    contasGerenciais: { listar: vi.fn() }
  }
}));

const paged = <T,>(items: T[]) => ({ items, page: 1, pageSize: 200, totalCount: items.length, totalPages: 1 });

const debito: ItemConciliacao = {
  id: 'i2', data: '2026-09-06', descricao: 'TARIFA PACOTE', valor: -30, tipo: 'Debito', status: 'Pendente',
  movimentacaoVinculadaId: null, movimentacaoVinculada: null, sugestao: null
};

function renderDialog(item: ItemConciliacao | null = debito, onCreated = vi.fn()) {
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <CriarLancamentoItemDialog conciliacaoId="c1" item={item} onClose={vi.fn()} onCreated={onCreated} />
    </QueryClientProvider>
  );
  return onCreated;
}

async function escolher(nome: string, opcao: string) {
  await userEvent.click(screen.getByRole('combobox', { name: nome }));
  await userEvent.click(await screen.findByRole('option', { name: opcao }));
}

describe('CriarLancamentoItemDialog (UX-W-22)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(cadastrosApi.pessoas.listar).mockResolvedValue(paged([{ id: 'p1', nome: 'Banco X' }]) as never);
    vi.mocked(cadastrosApi.formasPagamento.listar).mockResolvedValue(
      paged([
        { id: 'f1', nome: 'Débito em conta', ehCartao: false },
        { id: 'f2', nome: 'Cartão Visa', ehCartao: true }
      ]) as never
    );
    vi.mocked(cadastrosApi.contasGerenciais.listar).mockResolvedValue(
      paged([
        { id: 'g1', codigo: '3.1', descricao: 'Tarifas' },
        { id: 'g2', codigo: '3.2', descricao: 'Juros' }
      ]) as never
    );
    vi.mocked(conciliacoesApi.criarLancamento).mockResolvedValue({ itemId: 'i2', movimentacaoId: 'm9', contaPagarId: 'cp1', contaReceberId: null });
  });

  it('pré-preenche com o item, esconde formas de cartão e envia o lançamento', async () => {
    const onCreated = renderDialog();
    expect(screen.getByRole('dialog', { name: 'Criar lançamento' })).toBeInTheDocument();
    expect(screen.getByLabelText('Descrição')).toHaveValue('TARIFA PACOTE');
    expect(screen.getByLabelText('Valor do rateio 1')).toHaveValue('R$30,00');
    await waitFor(() => expect(cadastrosApi.pessoas.listar).toHaveBeenCalledWith(expect.objectContaining({ ehRecebedor: true })));
    expect(cadastrosApi.contasGerenciais.listar).toHaveBeenCalledWith(expect.objectContaining({ tipo: 'Despesa', aceitaLancamentos: true }));

    await userEvent.click(screen.getByRole('combobox', { name: 'Forma de pagamento' }));
    expect(await screen.findByRole('option', { name: 'Débito em conta' })).toBeInTheDocument();
    expect(screen.queryByRole('option', { name: 'Cartão Visa' })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('option', { name: 'Débito em conta' }));

    await escolher('Quem recebeu', 'Banco X');
    await escolher('Conta gerencial do rateio 1', '3.1 · Tarifas');
    await userEvent.click(screen.getByRole('button', { name: 'Criar e conciliar' }));

    await waitFor(() =>
      expect(conciliacoesApi.criarLancamento).toHaveBeenCalledWith('c1', 'i2', {
        descricao: 'TARIFA PACOTE',
        contraparteId: 'p1',
        formaPagamentoId: 'f1',
        rateios: [{ contaGerencialId: 'g1', valor: 30 }]
      })
    );
    expect(onCreated).toHaveBeenCalledWith(expect.objectContaining({ contaPagarId: 'cp1' }));
  });

  it('exige que o rateio some o valor do item', async () => {
    renderDialog();
    await escolher('Forma de pagamento', 'Débito em conta');
    await escolher('Quem recebeu', 'Banco X');
    await escolher('Conta gerencial do rateio 1', '3.1 · Tarifas');
    const valor = screen.getByLabelText('Valor do rateio 1');
    await userEvent.clear(valor);
    await userEvent.type(valor, '20');
    await userEvent.tab();
    await userEvent.click(screen.getByRole('button', { name: 'Criar e conciliar' }));
    expect(await screen.findByText(/O rateio precisa somar R\$\s?30,00, o valor do item\./)).toBeInTheDocument();
    expect(conciliacoesApi.criarLancamento).not.toHaveBeenCalled();

    // O segundo rateio já vem com a diferença.
    await userEvent.click(screen.getByRole('button', { name: 'Adicionar rateio' }));
    expect(screen.getByLabelText('Valor do rateio 2')).toHaveValue('R$10,00');
    await escolher('Conta gerencial do rateio 2', '3.2 · Juros');
    await userEvent.click(screen.getByRole('button', { name: 'Criar e conciliar' }));
    await waitFor(() =>
      expect(conciliacoesApi.criarLancamento).toHaveBeenCalledWith('c1', 'i2', expect.objectContaining({
        rateios: [{ contaGerencialId: 'g1', valor: 20 }, { contaGerencialId: 'g2', valor: 10 }]
      }))
    );
  });

  it('crédito pede quem pagou e conta de receita; erro da API aparece no diálogo', async () => {
    vi.mocked(conciliacoesApi.criarLancamento).mockRejectedValue(new Error('Forma de pagamento inválida.'));
    renderDialog({ ...debito, id: 'i3', descricao: 'PIX RECEBIDO', valor: 50, tipo: 'Credito' });
    await waitFor(() => expect(cadastrosApi.pessoas.listar).toHaveBeenCalledWith(expect.objectContaining({ ehPagador: true })));
    expect(cadastrosApi.contasGerenciais.listar).toHaveBeenCalledWith(expect.objectContaining({ tipo: 'Receita' }));
    await userEvent.click(screen.getByRole('button', { name: 'Criar e conciliar' }));
    expect(await screen.findByText('Informe quem fez o pagamento.')).toBeInTheDocument();
    await escolher('Quem pagou', 'Banco X');
    await escolher('Forma de pagamento', 'Débito em conta');
    await escolher('Conta gerencial do rateio 1', '3.1 · Tarifas');
    await userEvent.click(screen.getByRole('button', { name: 'Criar e conciliar' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Nada foi criado: Forma de pagamento inválida.');
    expect(screen.getByRole('dialog', { name: 'Criar lançamento' })).toBeInTheDocument();
  });
});
