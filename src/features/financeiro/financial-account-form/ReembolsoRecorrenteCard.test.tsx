import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi } from 'vitest';

vi.mock('../../../services/http/financeiro-api', () => ({
  financeiroApi: {
    reembolsos: {
      aplicarNaRecorrencia: vi.fn(),
      previaPropagacao: vi.fn(),
      propagar: vi.fn()
    }
  }
}));
vi.mock('../../../store/notification-store', () => ({ notify: vi.fn() }));

import { financeiroApi } from '../../../services/http/financeiro-api';
import { ReembolsoRecorrenteCard } from './ReembolsoRecorrenteCard';
import type { GrupoReembolsoInfo, PropagacaoReembolsoResponse } from '../../../types/financeiro';

const conta = {
  id: 'cr1', tipo: 'Receber' as const, descricao: 'Reembolso Nextfit', valorLiquido: 272,
  numeroParcela: 1, quantidadeParcelas: 1, statusCodigo: 'PENDENTE', statusNome: 'Pendente', pessoaNome: 'Atitude Pilates'
};

const modelo = {
  grupoReembolsoId: 'g1', regraRecorrenciaId: 'r1', valorTotal: 272, diaVencimento: 15, deslocamentoMeses: 0,
  competenciaInicial: '2026-12', pagadoresIds: ['p1'], pagadoresNomes: ['Atitude Pilates'], recebedorId: 'p2',
  recebedorNome: 'Michelle', formaPagamentoId: 'fp1', contasGerenciaisIds: ['cg1'], descricao: 'Reembolso Nextfit'
};

const baseProps = {
  contaId: 'cr1',
  isPagar: false,
  statusCodigo: 'PENDENTE',
  valorAtual: 272,
  pagadorAtualId: 'p1',
  recebedorAtualId: 'p2',
  formaPagamentoAtualId: 'fp1',
  pessoaOptions: [{ value: 'p1', label: 'Atitude Pilates' }, { value: 'p2', label: 'Michelle' }],
  formaPagamentoOptions: [{ value: 'fp1', label: 'Pix', ehCartao: false, baixarAutomaticamente: false }]
};

const previa: PropagacaoReembolsoResponse = {
  grupoReembolsoId: 'g1', escopo: 'EstaEFuturas', aplicada: false, totalAlteradas: 2, liquidadasIgnoradas: 1,
  itens: [
    { contaReceberId: 'cr1', competencia: '2027-01', vencimentoAtual: '2027-01-15', vencimentoNovo: '2027-01-15', valorAtual: 272, valorNovo: 300, statusCodigo: 'FUTURO', editadaIndividualmente: false },
    { contaReceberId: 'cr2', competencia: '2027-02', vencimentoAtual: '2027-02-15', vencimentoNovo: '2027-02-15', valorAtual: 250, valorNovo: 300, statusCodigo: 'FUTURO', editadaIndividualmente: true }
  ],
  resumo: 'Esta e as futuras em aberto: 2 reembolso(s) será(ão) alterado(s) — 01/2027, 02/2027 (editada individualmente, será sobrescrita).'
};

describe('ReembolsoRecorrenteCard', () => {
  beforeEach(() => vi.clearAllMocks());

  it('reembolso avulso de despesa recorrente oferece "Aplicar a toda a recorrência"', async () => {
    const grupo: GrupoReembolsoInfo = { grupoReembolsoId: 'g1', contas: [conta], regraRecorrenciaOrigemId: 'r1' };
    vi.mocked(financeiroApi.reembolsos.aplicarNaRecorrencia).mockResolvedValue({ grupoReembolsoId: 'g1', contasReceber: [], recorrente: true });
    const onAlterado = vi.fn();
    render(<ReembolsoRecorrenteCard {...baseProps} isPagar grupoReembolso={grupo} onAlterado={onAlterado} />);
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Aplicar a toda a recorrência' }));
    await user.click(screen.getByRole('button', { name: 'Aplicar' }));
    await waitFor(() => expect(financeiroApi.reembolsos.aplicarNaRecorrencia).toHaveBeenCalledWith('g1'));
    expect(onAlterado).toHaveBeenCalled();
  });

  it('sem recorrência na origem não mostra nada', () => {
    const { container } = render(<ReembolsoRecorrenteCard {...baseProps} grupoReembolso={{ grupoReembolsoId: 'g1', contas: [conta] }} onAlterado={vi.fn()} />);
    expect(container).toBeEmptyDOMElement();
  });

  it('mostra o modelo e, na conta do reembolso, edita com escopo e prévia', async () => {
    vi.mocked(financeiroApi.reembolsos.previaPropagacao).mockResolvedValue(previa);
    vi.mocked(financeiroApi.reembolsos.propagar).mockResolvedValue({ ...previa, aplicada: true });
    const onAlterado = vi.fn();
    render(<ReembolsoRecorrenteCard {...baseProps} grupoReembolso={{ grupoReembolsoId: 'g1', contas: [conta], recorrente: modelo }} onAlterado={onAlterado} />);
    expect(screen.getByText(/Reembolso recorrente/)).toBeInTheDocument();
    expect(screen.getByText(/dia 15/)).toBeInTheDocument();

    const user = userEvent.setup();
    const aplicar = screen.getByRole('button', { name: 'Aplicar alterações' });
    expect(aplicar).toBeDisabled();
    const dia = screen.getByLabelText('Dia do vencimento');
    await user.clear(dia);
    await user.type(dia, '31');
    await user.click(aplicar);
    await user.click(screen.getByRole('button', { name: 'Esta e as futuras em aberto' }));

    await waitFor(() => expect(financeiroApi.reembolsos.previaPropagacao).toHaveBeenCalledWith('g1',
      expect.objectContaining({ contaReceberId: 'cr1', escopo: 'EstaEFuturas', diaVencimento: 31, valor: null })));
    expect(await screen.findByText(/editada individualmente, será sobrescrita$/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Confirmar' }));
    await waitFor(() => expect(financeiroApi.reembolsos.propagar).toHaveBeenCalledWith('g1',
      expect.objectContaining({ escopo: 'EstaEFuturas', diaVencimento: 31 })));
    expect(onAlterado).toHaveBeenCalled();
  });

  it('só esta ocorrência envia escopo SoEsta', async () => {
    vi.mocked(financeiroApi.reembolsos.previaPropagacao).mockResolvedValue({ ...previa, escopo: 'SoEsta', itens: [previa.itens[0]], totalAlteradas: 1, resumo: 'Só esta ocorrência: 1 reembolso será(ão) alterado(s) (01/2027).' });
    render(<ReembolsoRecorrenteCard {...baseProps} grupoReembolso={{ grupoReembolsoId: 'g1', contas: [conta], recorrente: modelo }} onAlterado={vi.fn()} />);
    const user = userEvent.setup();
    await user.clear(screen.getByLabelText('Dia do vencimento'));
    await user.type(screen.getByLabelText('Dia do vencimento'), '40');
    await user.click(screen.getByRole('button', { name: 'Aplicar alterações' }));
    await user.click(screen.getByRole('button', { name: 'Só esta ocorrência' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/entre 1 e 31/);
    await user.clear(screen.getByLabelText('Dia do vencimento'));
    await user.type(screen.getByLabelText('Dia do vencimento'), '10');
    await user.click(screen.getByRole('button', { name: 'Aplicar alterações' }));
    await user.click(screen.getByRole('button', { name: 'Só esta ocorrência' }));
    await waitFor(() => expect(financeiroApi.reembolsos.previaPropagacao).toHaveBeenCalledWith('g1',
      expect.objectContaining({ escopo: 'SoEsta', diaVencimento: 10 })));
  });

  it('conta liquidada não é editável', () => {
    render(<ReembolsoRecorrenteCard {...baseProps} statusCodigo="LIQUIDADA" grupoReembolso={{ grupoReembolsoId: 'g1', contas: [conta], recorrente: modelo }} onAlterado={vi.fn()} />);
    expect(screen.queryByRole('button', { name: 'Aplicar alterações' })).not.toBeInTheDocument();
  });
});
