import { z } from 'zod';

const requiredText = (label: string) =>
  z.string().trim().min(1, `${label} é obrigatório.`);

export const MENSAGEM_CHAVE_PIX_PADRAO_OBRIGATORIA =
  'Com mais de uma chave Pix, marque qual é a padrão. A chave padrão é a que aparece para copiar nas contas a pagar dessa pessoa.';

/** Com uma única chave Pix, ela é a padrão (o backend faz o mesmo). */
export function normalizarChavesPixPadrao<T extends { padrao?: boolean }>(chaves: T[] | undefined): T[] {
  const lista = chaves ?? [];
  return lista.length === 1 ? [{ ...lista[0], padrao: true }] : lista;
}

export const pessoaSchema = z.object({
  nome: requiredText('Nome'),
  tipoPessoa: z.enum(['Fisica', 'Juridica']),
  cpfCnpj: z.string().trim(),
  email: z.string().trim().refine(
    (v) => v === '' || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v),
    { message: 'E-mail inválido.' }
  ),
  telefone: z.string().trim(),
  observacao: z.string().trim(),
  chavesPix: z
    .array(
      z.object({
        tipo: z.enum(['CpfCnpj', 'Email', 'Telefone', 'Aleatoria']),
        chave: requiredText('Chave Pix'),
        padrao: z.boolean().optional()
      })
    )
    .superRefine((items, context) => {
      const vistos = new Set<string>();
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

      items.forEach((item, index) => {
        if (item.tipo === 'Email' && item.chave && !emailRegex.test(item.chave)) {
          context.addIssue({
            code: z.ZodIssueCode.custom,
            message: 'E-mail inválido.',
            path: [index, 'chave']
          });
          return;
        }

        const chaveNormalizada =
          item.tipo === 'CpfCnpj' || item.tipo === 'Telefone'
            ? item.chave.replace(/\D/g, '')
            : item.chave.trim().toLowerCase();
        const chaveComposta = `${item.tipo}:${chaveNormalizada}`;

        if (vistos.has(chaveComposta)) {
          context.addIssue({
            code: z.ZodIssueCode.custom,
            message: 'Chave Pix duplicada.',
            path: [index, 'chave']
          });
          return;
        }

        vistos.add(chaveComposta);
      });

      if (items.length > 1 && items.filter((item) => item.padrao).length !== 1) {
        context.addIssue({
          code: z.ZodIssueCode.custom,
          message: MENSAGEM_CHAVE_PIX_PADRAO_OBRIGATORIA,
          path: []
        });
      }
    }),
  ehPagador: z.boolean(),
  ehRecebedor: z.boolean(),
  contaGerencialDespesaId: z.string(),
  contaGerencialReceitaId: z.string()
});

export const formaPagamentoSchema = z.object({
  nome: requiredText('Nome'),
  tipo: z.enum(['Dinheiro', 'Pix', 'Boleto', 'Transferencia', 'Debito', 'Credito', 'Outro']),
  ehCartao: z.boolean(),
  baixarAutomaticamente: z.boolean(),
  ativo: z.boolean()
});

export const contaBancariaSchema = z.object({
  nome: requiredText('Nome'),
  banco: requiredText('Banco'),
  agencia: z.string().trim(),
  numeroConta: z.string().trim(),
  tipoConta: z.string().trim(),
  saldoInicial: z.number(),
  dataSaldoInicial: requiredText('Data do saldo inicial'),
  limiteCartoesCompartilhado: z.number().nullable(),
  responsavelPessoaId: z.string().nullable().optional(),
  ativo: z.boolean(),
  icone: z.string().nullable(),
  cor: z.string().nullable()
});

export const cartaoSchema = z.object({
  nome: requiredText('Nome'),
  bandeira: requiredText('Bandeira'),
  numeroFinal: z.string().trim().regex(/^\d{4}$/, 'Número final deve possuir 4 dígitos.'),
  diaFechamentoFatura: z
    .number({ error: 'Dia de fechamento deve ser numérico.' })
    .int('Dia de fechamento deve ser numérico.')
    .min(1, 'Dia de fechamento deve estar entre 1 e 31.')
    .max(31, 'Dia de fechamento deve estar entre 1 e 31.'),
  diaVencimentoFatura: z
    .number({ error: 'Dia de vencimento deve ser numérico.' })
    .int('Dia de vencimento deve ser numérico.')
    .min(1, 'Dia de vencimento deve estar entre 1 e 31.')
    .max(31, 'Dia de vencimento deve estar entre 1 e 31.'),
  contaBancariaPagamentoPadraoId: z.string().trim(),
  limiteCredito: z.number().nullable(),
  ativo: z.boolean(),
  icone: z.string().nullable().optional(),
  cor: z.string().nullable().optional(),
  recebedorPadraoFaturaId: z.string().trim().optional(),
  formaPagamentoPadraoFaturaId: z.string().trim().optional(),
  pagadorPadraoId: z.string().trim().optional()
});

export const contaGerencialSchema = z.object({
  codigo: z.string().trim(),
  descricao: requiredText('Descrição'),
  tipo: z.enum(['Receita', 'Despesa']),
  contaPaiId: z.string().trim(),
  membroPadraoId: z.string().trim(),
  contaGerencialContrariaId: z.string().trim(),
  ativo: z.boolean(),
  ehPadraoRecebimentoFaturaCartao: z.boolean()
});

/**
 * ARQ-04: os quick-adds validam com o MESMO schema do formulário completo, só nos campos que exibem
 * (`schema.pick`), em vez de reescrever as regras e as mensagens. Devolve a primeira mensagem, ou `undefined`.
 */
export function firstSchemaError<TShape extends z.ZodRawShape, TKeys extends keyof TShape & string>(
  schema: z.ZodObject<TShape>,
  values: { [K in TKeys]: unknown }
): string | undefined {
  const mask = Object.fromEntries(Object.keys(values).map((key) => [key, true])) as Record<TKeys, true>;
  const result = schema.pick(mask as never).safeParse(values);
  return result.success ? undefined : result.error.issues[0]?.message;
}
