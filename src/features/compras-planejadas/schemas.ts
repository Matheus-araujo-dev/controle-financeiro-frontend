import { z } from 'zod';
import { todayIso } from '../../shared/date';
import { isSafeHttpUrl } from '../../shared/safe-url';

const requiredText = (label: string) =>
  z.string().trim().min(1, `${label} é obrigatório.`);

type CompraPlanejadaSchemaOptions = {
  /** Na edição, a data já salva continua válida mesmo que tenha ficado no passado. */
  dataDesejadaOriginal?: string | null;
};

export const buildCompraPlanejadaSchema = ({ dataDesejadaOriginal }: CompraPlanejadaSchemaOptions = {}) => z.object({
  titulo: requiredText('Título'),
  descricao: z.string().trim(),
  valorEstimado: z.number().positive('Valor estimado deve ser maior que zero.'),
  dataDesejada: z.string().trim().nullable().refine(value => !value || z.iso.date().safeParse(value).success, {
    message: 'Informe uma data válida ou deixe em branco.'
  }),
  prioridade: z.enum(['Baixa', 'Media', 'Alta']),
  status: z.enum(['Planejada', 'Comprada', 'Cancelada']),
  parcelavel: z.boolean(),
  quantidadeParcelasDesejada: z.number().nullable(),
  contaGerencialId: requiredText('Conta gerencial'),
  pagadorId: requiredText('Pagador'),
  // SEG-07: só http(s); `javascript:`/`data:` passariam em `z.string().url()`.
  link: z.string().trim().refine((value) => value === '' || isSafeHttpUrl(value), {
    message: 'Link deve ser uma URL válida começando com http:// ou https://.'
  }),
  observacao: z.string().trim()
}).superRefine((values, context) => {
  if (values.dataDesejada && values.dataDesejada < todayIso() && values.dataDesejada !== dataDesejadaOriginal) {
    context.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['dataDesejada'],
      message: 'Data desejada não pode ser menor que a data atual.'
    });
  }

  if (values.quantidadeParcelasDesejada !== null && values.quantidadeParcelasDesejada < 2) {
    context.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['quantidadeParcelasDesejada'],
      message: 'Quantidade de parcelas desejada deve ser maior ou igual a 2.'
    });
  }
});

export const compraPlanejadaSchema = buildCompraPlanejadaSchema();

export const realizarCompraPlanejadaSchema = z.object({
  dataCompra: requiredText('Data da compra'),
  // PROD-01: valor real pago (pré-preenchido com a estimativa); vira o valor do lançamento.
  valorCompra: z.number().nullable().refine(value => value !== null && value > 0, { message: 'Informe o valor da compra.' }),
  dataVencimento: z.string().trim(),
  recebedorId: requiredText('Recebedor'),
  formaPagamentoId: requiredText('Forma de pagamento'),
  cartaoId: z.string().trim(),
  contaBancariaId: z.string().trim(),
  quantidadeParcelas: z.number().int().min(1, 'Quantidade de parcelas deve ser maior que zero.'),
  numeroDocumento: z.string().trim(),
  descricao: requiredText('Descrição'),
  observacao: z.string().trim(),
  formaEhCartao: z.boolean(),
  formaBaixarAutomaticamente: z.boolean(),
  compraParcelavel: z.boolean()
}).superRefine((values, context) => {
  if (values.formaEhCartao) {
    if (!values.cartaoId) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['cartaoId'],
        message: 'Cartão é obrigatório.'
      });
    }

    if (values.quantidadeParcelas > 1 && !values.compraParcelavel) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['quantidadeParcelas'],
        message: 'Esta compra planejada não está marcada como parcelável.'
      });
    }
  }

  if (!values.formaEhCartao && !values.formaBaixarAutomaticamente && !values.dataVencimento) {
    context.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['dataVencimento'],
      message: 'Data de vencimento é obrigatória quando a forma não faz baixa automática.'
    });
  }

  if (!values.formaEhCartao && values.formaBaixarAutomaticamente && !values.contaBancariaId) {
    context.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['contaBancariaId'],
      message: 'Conta bancária é obrigatória para baixa automática.'
    });
  }
});
