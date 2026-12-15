import { describe, expect, it } from 'vitest';
import { analisarCodigoPagamento, crc16, descreverTipoCodigo, formatarCodigoParaExibir } from './codigo-pagamento';

const PIX = '00020126580014br.gov.bcb.pix0136123e4567-e12b-12d1-a456-4266554400005204000053039865802BR5913Fulano de Tal6008BRASILIA62070503***63041D3D';
const PIX_VALOR = '00020126330014br.gov.bcb.pix0111123456789095204000053039865406123.455802BR5905TESTE6009SAO PAULO62070503***63048D31';
const BOLETO = '00190500954014481606906809350314337370000000100';
const BARRAS = '00193373700000001000500940144816060680935031';
const ARRECADACAO = '858900004609524601791605607593050865831483000010';

function ok(entrada: string, referencia?: string) {
  const resultado = analisarCodigoPagamento(entrada, referencia);
  if (!resultado.ok) throw new Error(resultado.erro);
  return resultado.valor;
}

describe('analisarCodigoPagamento', () => {
  it('reconhece Pix copia e cola com CRC válido', () => {
    expect(crc16(PIX.slice(0, -4))).toBe('1D3D');
    const pix = ok(PIX);
    expect(pix.tipo).toBe('PIX_COPIA_E_COLA');
    expect(pix.nomeRecebedor).toBe('Fulano de Tal');
    expect(ok(PIX_VALOR).valor).toBe(123.45);
  });

  it('rejeita Pix com CRC errado', () => {
    const resultado = analisarCodigoPagamento(PIX.slice(0, -1) + 'E');
    expect(resultado.ok).toBe(false);
  });

  it('normaliza a linha digitável bancária e lê valor', () => {
    const boleto = ok('00190.50095 40144.816069 06809.350314 3 37370000000100');
    expect(boleto.tipo).toBe('BOLETO_BANCARIO');
    expect(boleto.codigo).toBe(BOLETO);
    expect(boleto.valor).toBe(1);
  });

  it('aceita código de barras de 44 dígitos', () => {
    expect(ok(BARRAS).codigo).toBe(BOLETO);
  });

  it('reconhece boleto de arrecadação e rejeita DV errado', () => {
    expect(ok(ARRECADACAO).tipo).toBe('BOLETO_ARRECADACAO');
    expect(analisarCodigoPagamento('858900004608524601791605607593050865831483000010').ok).toBe(false);
    expect(analisarCodigoPagamento('00190500944014481606906809350314337370000000100').ok).toBe(false);
  });

  it('reconhece chaves Pix', () => {
    expect(ok('Fulano@Exemplo.com').codigo).toBe('fulano@exemplo.com');
    expect(ok('123e4567-e12b-12d1-a456-426655440000').tipo).toBe('CHAVE_PIX');
  });

  it('explica códigos não reconhecidos', () => {
    expect(analisarCodigoPagamento('').ok).toBe(false);
    expect(analisarCodigoPagamento('abc').ok).toBe(false);
    expect(analisarCodigoPagamento('123').ok).toBe(false);
    expect(analisarCodigoPagamento('x'.repeat(600)).ok).toBe(false);
  });

  it('descreve e formata', () => {
    expect(descreverTipoCodigo('BOLETO_BANCARIO')).toBe('Boleto');
    expect(formatarCodigoParaExibir(BOLETO)).toContain(' ');
    expect(formatarCodigoParaExibir('chave@x.com')).toBe('chave@x.com');
  });
});
