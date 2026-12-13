import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ConciliacaoFaturaLote } from './ConciliacaoFaturaLote';
import { criarRascunho, type RascunhoLancamento } from './conciliacao-fatura-form';
import type { OpcoesConciliacao } from './ConciliacaoFaturaCampos';

const options = { pagadores: [{ value: 'p1', label: 'Ana' }], recebedores: [], despesas: [], receitas: [], formas: [] } as unknown as OpcoesConciliacao;
const item = { id: 'i', data: '2026-09-10', descricaoOriginal: 'Compra', valor: 50, quantidadeParcelas: 1 } as Parameters<typeof criarRascunho>[0];

async function escolher(label: string, opcao: string) {
  await userEvent.click(screen.getByRole('combobox', { name: label }));
  await userEvent.click(await screen.findByRole('option', { name: opcao }));
}

describe('ConciliacaoFaturaLote', () => {
  it('não liga o reembolso em estornos ao aplicar em lote (BUG-45)', async () => {
    let transform: ((r: RascunhoLancamento, valor: number) => RascunhoLancamento) | undefined;
    render(<ConciliacaoFaturaLote ids={['i', 'j']} options={options} disabled={false} onApply={(_ids, t) => { transform = t; }} />);

    await escolher('Campo para preencher em lote', 'Gerar reembolso');
    await escolher('Valor em lote', 'Sim');
    await userEvent.click(screen.getByRole('button', { name: 'Aplicar aos 2 selecionados' }));

    const compra = criarRascunho(item, '2026-09-20', 'cartao');
    const estorno = criarRascunho({ ...item, valor: -50 }, '2026-09-20', 'cartao');
    expect(transform!(compra, 50).gerarReembolso).toBe(true);
    expect(transform!(estorno, -50).gerarReembolso).toBe(false);
  });

  it('também ignora estornos ao definir o pagador do reembolso', async () => {
    let transform: ((r: RascunhoLancamento, valor: number) => RascunhoLancamento) | undefined;
    render(<ConciliacaoFaturaLote ids={['i']} options={options} disabled={false} onApply={(_ids, t) => { transform = t; }} />);

    await escolher('Campo para preencher em lote', 'Pagador do reembolso');
    await escolher('Valor em lote', 'Ana');
    await userEvent.click(screen.getByRole('button', { name: 'Aplicar aos 1 selecionados' }));

    const estorno = criarRascunho({ ...item, valor: -50 }, '2026-09-20', 'cartao');
    expect(transform!(estorno, -50)).toBe(estorno);
    expect(transform!(criarRascunho(item, '2026-09-20', 'cartao'), 50).reembolso.pagadoresIds).toEqual(['p1']);
  });
});
