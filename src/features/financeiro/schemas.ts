import { z } from 'zod';
import { analisarCodigoPagamento } from '../../shared/codigo-pagamento';
import { calculateValorLiquido } from './module-config';
import { sumCurrency, toCentavos } from '../../shared/currency';
import { MENSAGEM_MODO_DIVISAO_OBRIGATORIO, modoDivisaoPendente } from '../../shared/modo-divisao';

const rateioSchema = z.object({
  contaGerencialId: z.string().min(1, 'Conta gerencial obrigatória'),
  valor: z.number({ message: 'Informe o valor do rateio' }).positive('Valor do rateio deve ser maior que zero')
});

export const financialAccountFormSchema = z
  .object({
    origemCompraPlanejadaId: z.string(),
    numeroDocumento: z.string(),
    pessoaId: z.string().min(1, 'Selecione a pessoa'),
    responsavelId: z.string().min(1, 'Selecione o membro'),
    dataEmissao: z.string(),
    dataVencimento: z.string().min(1, 'Informe a data de vencimento'),
    formaPagamentoId: z.string().min(1, 'Selecione a forma de pagamento'),
    cartaoId: z.string(),
    contaBancariaId: z.string(),
    dataLiquidacao: z.string(),
    dataCompra: z.string(),
    valorOriginal: z.number({ message: 'Informe o valor' }).positive('Informe um valor maior que zero'),
    valorDesconto: z.number({ message: 'Informe o desconto' }).nonnegative('O desconto não pode ser negativo'),
    valorJuros: z.number({ message: 'Informe os juros' }).nonnegative('Os juros não podem ser negativos'),
    valorMulta: z.number({ message: 'Informe a multa' }).nonnegative('A multa não pode ser negativa'),
    quantidadeParcelas: z.number({ message: 'Quantidade de parcelas inválida' }).int('Quantidade de parcelas inválida').min(1, 'Quantidade de parcelas inválida'),
    descricao: z.string().min(1, 'Descrição obrigatória'),
    observacao: z.string(),
    rateios: z.array(rateioSchema).min(1, 'Informe ao menos um rateio'),
    ehRecorrente: z.boolean(),
    recorrenciaTipoPeriodicidade: z.literal('Mensal'),
    recorrenciaTipoDia: z.enum(['DiaFixo', 'DiaUtil']),
    recorrenciaDiaOrdemMensal: z
      .number({ message: 'Informe um dia entre 1 e 31' })
      .int('Informe um dia entre 1 e 31')
      .min(1, 'Informe um dia entre 1 e 31')
      .max(31, 'Informe um dia entre 1 e 31'),
    recorrenciaDataInicio: z.string(),
    recorrenciaDataFim: z.string(),
    recorrenciaPermiteEdicaoOcorrenciaIndividual: z.boolean(),
    recorrenciaObservacao: z.string(),
    responsaveisAdicionaisIds: z.array(z.string()),
    responsaveisValores: z.array(z.number()),
    modoDivisao: z.enum(['', 'ContaPorPessoa', 'ContaUnica']).optional(),
    codigoPagamento: z.string().optional()
  })
  .superRefine((values, context) => {
    const codigoPagamento = values.codigoPagamento?.trim();
    if (codigoPagamento) {
      const analise = analisarCodigoPagamento(codigoPagamento);
      if (!analise.ok) {
        context.addIssue({ code: z.ZodIssueCode.custom, path: ['codigoPagamento'], message: analise.erro });
      }
    }

    const valorLiquido = calculateValorLiquido(values);
    const totalRateios = values.rateios.reduce((total, item) => total + item.valor, 0);

    if (Math.abs(totalRateios - valorLiquido) > 0.009) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['rateios'],
        message: 'A soma dos rateios deve fechar exatamente o valor líquido.'
      });
    }

    // Divisão por membro só é enviada quando cobre todos os selecionados; aí precisa fechar o líquido.
    const membrosSelecionados = [values.responsavelId, ...values.responsaveisAdicionaisIds].filter(Boolean).length;
    if (
      membrosSelecionados > 1 &&
      values.responsaveisValores.length === membrosSelecionados &&
      toCentavos(sumCurrency(values.responsaveisValores)) !== toCentavos(valorLiquido)
    ) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['responsaveisValores'],
        message: 'A divisão entre os membros deve somar exatamente o valor líquido.'
      });
    }

    // Com 2+ responsáveis não há padrão: o usuário escolhe uma conta por pessoa ou conta única.
    if (modoDivisaoPendente(membrosSelecionados, values.modoDivisao)) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['modoDivisao'],
        message: MENSAGEM_MODO_DIVISAO_OBRIGATORIO
      });
    }

    // Em compra no cartão o vencimento acompanha a data da compra e os campos de emissão e
    // vencimento ficam ocultos: validar o que o usuário não vê travava o salvar sem mensagem (R2-FE-41).
    if (
      values.cartaoId.trim() === '' &&
      values.dataEmissao.trim() !== '' &&
      values.dataVencimento.trim() !== '' &&
      values.dataVencimento < values.dataEmissao
    ) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['dataVencimento'],
        message: 'A data de vencimento não pode ser anterior à data de emissão.'
      });
    }

    if (values.ehRecorrente) {
      if (values.quantidadeParcelas !== 1) {
        context.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['quantidadeParcelas'],
          message: 'Recorrência não pode ser combinada com parcelamento.'
        });
      }

      if (values.recorrenciaDataFim.trim() !== '' && !/^\d{4}-\d{2}$/.test(values.recorrenciaDataFim.trim())) {
        context.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['recorrenciaDataFim'],
          message: 'Informe o mês final no formato mês/ano.'
        });
      }

      if (
        values.recorrenciaDataFim.trim() !== '' &&
        values.recorrenciaDataInicio.trim() !== '' &&
        values.recorrenciaDataFim < values.recorrenciaDataInicio.slice(0, 7)
      ) {
        context.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['recorrenciaDataFim'],
          message: 'Data fim deve ser maior ou igual à data de início.'
        });
      }
    }
  });
