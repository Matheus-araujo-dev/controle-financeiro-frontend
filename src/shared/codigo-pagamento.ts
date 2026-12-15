/**
 * Código de pagamento (Pix/boleto) no cliente: as mesmas regras do domínio do backend
 * (`CodigoPagamento`) para dar retorno imediato ao digitar/colar e para ler QR Codes no navegador.
 * O backend valida de novo ao salvar.
 */
export type TipoCodigoPagamento = 'PIX_COPIA_E_COLA' | 'CHAVE_PIX' | 'BOLETO_BANCARIO' | 'BOLETO_ARRECADACAO';

export type CodigoPagamentoAnalisado = {
  tipo: TipoCodigoPagamento;
  codigo: string;
  valor: number | null;
  /** ISO (aaaa-mm-dd), só no boleto bancário com fator de vencimento. */
  vencimento: string | null;
  nomeRecebedor: string | null;
};

export type ResultadoAnalise = { ok: true; valor: CodigoPagamentoAnalisado } | { ok: false; erro: string };

export const TAMANHO_MAXIMO_CODIGO = 512;

const DESCRICOES: Record<TipoCodigoPagamento, string> = {
  PIX_COPIA_E_COLA: 'Pix copia e cola',
  CHAVE_PIX: 'Chave Pix',
  BOLETO_BANCARIO: 'Boleto',
  BOLETO_ARRECADACAO: 'Boleto de concessionária/tributo'
};

export function descreverTipoCodigo(tipo: string | null | undefined): string {
  if (!tipo) return '';
  return DESCRICOES[tipo as TipoCodigoPagamento] ?? tipo;
}

function modulo10(numero: string): number {
  let soma = 0;
  let peso = 2;
  for (let i = numero.length - 1; i >= 0; i--) {
    const produto = Number(numero[i]) * peso;
    soma += Math.floor(produto / 10) + (produto % 10);
    peso = peso === 2 ? 1 : 2;
  }
  return (10 - (soma % 10)) % 10;
}

function somaModulo11(numero: string): number {
  let soma = 0;
  let peso = 2;
  for (let i = numero.length - 1; i >= 0; i--) {
    soma += Number(numero[i]) * peso;
    peso = peso === 9 ? 2 : peso + 1;
  }
  return soma;
}

function modulo11Arrecadacao(numero: string): number {
  const resto = somaModulo11(numero) % 11;
  return resto === 0 || resto === 1 ? 0 : 11 - resto;
}

function dvGeralBancario(barras: string): number {
  const dv = 11 - (somaModulo11(barras.slice(0, 4) + barras.slice(5)) % 11);
  return dv === 0 || dv === 10 || dv === 11 ? 1 : dv;
}

export function crc16(payload: string): string {
  let crc = 0xffff;
  for (const byte of new TextEncoder().encode(payload)) {
    crc ^= byte << 8;
    for (let i = 0; i < 8; i++) {
      crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}

function lerTlv(payload: string): Map<string, string> | null {
  const campos = new Map<string, string>();
  let i = 0;
  while (i + 4 <= payload.length) {
    const id = payload.slice(i, i + 2);
    const tamanhoTexto = payload.slice(i + 2, i + 4);
    if (!/^\d{2}$/.test(tamanhoTexto)) return null;
    const tamanho = Number(tamanhoTexto);
    if (i + 4 + tamanho > payload.length) return null;
    campos.set(id, payload.slice(i + 4, i + 4 + tamanho));
    i += 4 + tamanho;
  }
  return i === payload.length ? campos : null;
}

function addDias(iso: string, dias: number): string {
  const data = new Date(`${iso}T12:00:00Z`);
  data.setUTCDate(data.getUTCDate() + dias);
  return data.toISOString().slice(0, 10);
}

function diasEntre(a: string, b: string): number {
  return Math.abs(Date.parse(`${a}T12:00:00Z`) - Date.parse(`${b}T12:00:00Z`)) / 86_400_000;
}

function vencimentoBancario(linha: string, referencia: string): string | null {
  const fator = Number(linha.slice(33, 37));
  if (fator === 0) return null;
  const antigo = addDias('1997-10-07', fator);
  const novo = addDias('2025-02-22', fator - 1000);
  return diasEntre(novo, referencia) <= diasEntre(antigo, referencia) ? novo : antigo;
}

function valorCentavos(texto: string): number | null {
  const valor = Number(texto) / 100;
  return valor > 0 ? valor : null;
}

function barrasArrecadacao(linha: string): string {
  return linha.slice(0, 11) + linha.slice(12, 23) + linha.slice(24, 35) + linha.slice(36, 47);
}

function cpfValido(cpf: string): boolean {
  if (/^(\d)\1+$/.test(cpf)) return false;
  const dv = (quantidade: number) => {
    let soma = 0;
    for (let i = 0; i < quantidade; i++) soma += Number(cpf[i]) * (quantidade + 1 - i);
    const resto = soma % 11;
    return resto < 2 ? 0 : 11 - resto;
  };
  return dv(9) === Number(cpf[9]) && dv(10) === Number(cpf[10]);
}

function cnpjValido(cnpj: string): boolean {
  if (/^(\d)\1+$/.test(cnpj)) return false;
  const dv = (quantidade: number) => {
    const pesos = quantidade === 12 ? [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2] : [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
    let soma = 0;
    for (let i = 0; i < quantidade; i++) soma += Number(cnpj[i]) * pesos[i];
    const resto = soma % 11;
    return resto < 2 ? 0 : 11 - resto;
  };
  return dv(12) === Number(cnpj[12]) && dv(13) === Number(cnpj[13]);
}

const erro = (mensagem: string): ResultadoAnalise => ({ ok: false, erro: mensagem });
const sucesso = (valor: Omit<CodigoPagamentoAnalisado, 'valor' | 'vencimento' | 'nomeRecebedor'> & Partial<CodigoPagamentoAnalisado>): ResultadoAnalise => ({
  ok: true,
  valor: { valor: null, vencimento: null, nomeRecebedor: null, ...valor }
});

function analisarPix(texto: string): ResultadoAnalise {
  const valor = texto.replace(/[\r\n]/g, '');
  if (valor.length < 30 || valor.slice(-8, -4) !== '6304') return erro('Pix copia e cola incompleto: falta o CRC no final do código.');
  if (crc16(valor.slice(0, -4)) !== valor.slice(-4).toUpperCase()) {
    return erro('Pix copia e cola inválido: o CRC não confere (o código pode ter sido copiado pela metade).');
  }
  const campos = lerTlv(valor);
  if (!campos || campos.size === 0) return erro('Pix copia e cola inválido: estrutura do código não reconhecida.');
  const valorPix = Number(campos.get('54'));
  return sucesso({
    tipo: 'PIX_COPIA_E_COLA',
    codigo: valor.slice(0, -4) + valor.slice(-4).toUpperCase(),
    valor: Number.isFinite(valorPix) && valorPix > 0 ? valorPix : null,
    nomeRecebedor: campos.get('59')?.trim() ?? null
  });
}

function analisarLinhaBancaria(linha: string, referencia: string): ResultadoAnalise {
  if (modulo10(linha.slice(0, 9)) !== Number(linha[9]) || modulo10(linha.slice(10, 20)) !== Number(linha[20]) || modulo10(linha.slice(21, 31)) !== Number(linha[31])) {
    return erro('Linha digitável inválida: o dígito verificador de um dos campos não confere.');
  }
  const barras = linha.slice(0, 4) + linha[32] + linha.slice(33, 47) + linha.slice(4, 9) + linha.slice(10, 20) + linha.slice(21, 31);
  if (dvGeralBancario(barras) !== Number(barras[4])) return erro('Linha digitável inválida: o dígito verificador geral não confere.');
  return sucesso({ tipo: 'BOLETO_BANCARIO', codigo: linha, valor: valorCentavos(linha.slice(37, 47)), vencimento: vencimentoBancario(linha, referencia) });
}

function validarDvGeralArrecadacao(barras: string): string | null {
  if (!'6789'.includes(barras[2])) return 'Código de arrecadação inválido: identificador de valor desconhecido.';
  const semDv = barras.slice(0, 3) + barras.slice(4);
  const dv = '89'.includes(barras[2]) ? modulo11Arrecadacao(semDv) : modulo10(semDv);
  return dv === Number(barras[3]) ? null : 'Código de arrecadação inválido: o dígito verificador geral não confere.';
}

function sucessoArrecadacao(linha: string): ResultadoAnalise {
  const barras = barrasArrecadacao(linha);
  const valor = barras[2] === '6' || barras[2] === '8' ? valorCentavos(barras.slice(4, 15)) : null;
  return sucesso({ tipo: 'BOLETO_ARRECADACAO', codigo: linha, valor });
}

function analisarLinhaArrecadacao(linha: string): ResultadoAnalise {
  if (linha[0] !== '8') return erro('Linha digitável de 48 dígitos inválida: deveria começar com 8.');
  const usaModulo11 = '89'.includes(linha[2]);
  for (let bloco = 0; bloco < 4; bloco++) {
    const dados = linha.slice(bloco * 12, bloco * 12 + 11);
    const dv = usaModulo11 ? modulo11Arrecadacao(dados) : modulo10(dados);
    if (dv !== Number(linha[bloco * 12 + 11])) return erro(`Linha digitável inválida: o dígito verificador do bloco ${bloco + 1} não confere.`);
  }
  const problema = validarDvGeralArrecadacao(barrasArrecadacao(linha));
  return problema ? erro(problema) : sucessoArrecadacao(linha);
}

function analisarCodigoDeBarras(barras: string, referencia: string): ResultadoAnalise {
  if (barras[0] === '8') {
    const problema = validarDvGeralArrecadacao(barras);
    if (problema) return erro(problema);
    const usaModulo11 = '89'.includes(barras[2]);
    let linha = '';
    for (let bloco = 0; bloco < 4; bloco++) {
      const dados = barras.slice(bloco * 11, bloco * 11 + 11);
      linha += dados + String(usaModulo11 ? modulo11Arrecadacao(dados) : modulo10(dados));
    }
    return sucessoArrecadacao(linha);
  }
  if (dvGeralBancario(barras) !== Number(barras[4])) return erro('Código de barras inválido: o dígito verificador não confere.');
  const campo1 = barras.slice(0, 4) + barras.slice(19, 24);
  const campo2 = barras.slice(24, 34);
  const campo3 = barras.slice(34, 44);
  const linha = `${campo1}${modulo10(campo1)}${campo2}${modulo10(campo2)}${campo3}${modulo10(campo3)}${barras[4]}${barras.slice(5, 19)}`;
  return analisarLinhaBancaria(linha, referencia);
}

function analisarChaveNumerica(texto: string, digitos: string): ResultadoAnalise | null {
  if (texto.startsWith('+')) {
    return digitos.length >= 12 && digitos.length <= 13 ? sucesso({ tipo: 'CHAVE_PIX', codigo: `+${digitos}` }) : null;
  }
  if (digitos.length === 11 && cpfValido(digitos)) return sucesso({ tipo: 'CHAVE_PIX', codigo: digitos });
  if (digitos.length === 14 && cnpjValido(digitos)) return sucesso({ tipo: 'CHAVE_PIX', codigo: digitos });
  if (digitos.length === 11 && digitos[2] === '9') return sucesso({ tipo: 'CHAVE_PIX', codigo: `+55${digitos}` });
  if (digitos.length === 13 && digitos.startsWith('55')) return sucesso({ tipo: 'CHAVE_PIX', codigo: `+${digitos}` });
  return null;
}

/** Detecta o tipo, valida (CRC/DVs) e normaliza. `referencia` (aaaa-mm-dd) escolhe a leitura do fator de vencimento. */
export function analisarCodigoPagamento(entrada: string | null | undefined, referencia = new Date().toISOString().slice(0, 10)): ResultadoAnalise {
  const texto = (entrada ?? '').trim();
  if (!texto) return erro('Informe o código de pagamento.');
  if (texto.length > TAMANHO_MAXIMO_CODIGO) return erro(`O código de pagamento excede ${TAMANHO_MAXIMO_CODIGO} caracteres.`);
  if (texto.startsWith('000201')) return analisarPix(texto);

  if (/^\+?[\d\s.\-/()]+$/.test(texto)) {
    const digitos = texto.replace(/\D/g, '');
    if (digitos.length === 47) return analisarLinhaBancaria(digitos, referencia);
    if (digitos.length === 48) return analisarLinhaArrecadacao(digitos);
    if (digitos.length === 44) return analisarCodigoDeBarras(digitos, referencia);
    return (
      analisarChaveNumerica(texto, digitos) ??
      erro('Código de pagamento não reconhecido: a linha digitável tem 47 (boleto) ou 48 dígitos (concessionária/tributo), o código de barras 44, e CPF/CNPJ precisam ser válidos.')
    );
  }

  if (texto.includes('@')) {
    const email = texto.toLowerCase();
    return email.length <= 77 && /^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/.test(email)
      ? sucesso({ tipo: 'CHAVE_PIX', codigo: email })
      : erro('E-mail da chave Pix inválido.');
  }

  if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(texto)) {
    return sucesso({ tipo: 'CHAVE_PIX', codigo: texto.toLowerCase() });
  }

  return erro('Código de pagamento não reconhecido. Use um Pix copia e cola, uma chave Pix (CPF, CNPJ, e-mail, telefone ou aleatória) ou a linha digitável do boleto.');
}

/** Linha digitável agrupada para leitura (o valor copiado continua sem espaços). */
export function formatarCodigoParaExibir(codigo: string): string {
  if (/^\d{47}$/.test(codigo)) {
    return `${codigo.slice(0, 5)}.${codigo.slice(5, 10)} ${codigo.slice(10, 15)}.${codigo.slice(15, 21)} ${codigo.slice(21, 26)}.${codigo.slice(26, 32)} ${codigo[32]} ${codigo.slice(33)}`;
  }
  if (/^\d{48}$/.test(codigo)) {
    return [0, 1, 2, 3].map((b) => `${codigo.slice(b * 12, b * 12 + 11)}-${codigo[b * 12 + 11]}`).join(' ');
  }
  return codigo;
}
