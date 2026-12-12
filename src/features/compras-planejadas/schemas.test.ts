import { compraPlanejadaSchema } from './schemas';
const base = { titulo: 'Mouse', descricao: '', valorEstimado: 200, dataDesejada: '', prioridade: 'Media', status: 'Planejada', parcelavel: false, quantidadeParcelasDesejada: null, contaGerencialId: 'one', pagadorId: 'two', link: '', observacao: '' };
it.each(['', null])('aceita data opcional %s', dataDesejada => {
  expect(compraPlanejadaSchema.safeParse({ ...base, dataDesejada }).success).toBe(true);
});
it.each(['2030-02-30', 'não é data', '2020-01-01'])('recusa data inválida ou passada %s', dataDesejada => {
  const result = compraPlanejadaSchema.safeParse({ ...base, dataDesejada });
  expect(result.success).toBe(false);
  if (!result.success) expect(result.error.issues.some(issue => issue.path[0] === 'dataDesejada')).toBe(true);
});
it.each(['javascript:alert(document.cookie)', 'data:text/html,oi', 'ftp://host/a'])('recusa link com esquema não web %s (SEG-07)', link => {
  const result = compraPlanejadaSchema.safeParse({ ...base, link });
  expect(result.success).toBe(false);
  if (!result.success) expect(result.error.issues.some(issue => issue.path[0] === 'link')).toBe(true);
});
it('aceita link https (SEG-07)', () => {
  expect(compraPlanejadaSchema.safeParse({ ...base, link: 'https://loja.com/p/1' }).success).toBe(true);
});
