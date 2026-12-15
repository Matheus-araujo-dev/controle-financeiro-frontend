import type { PreferenciaTipoAlerta, PreferenciasAlerta } from '../../types/alertas';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const HORARIO_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;
export const MAXIMO_HORARIOS = 8;
export const MAXIMO_ANTECEDENCIA = 60;
export const ANTECEDENCIAS_SUGERIDAS = [0, 1, 2, 3, 5, 7, 10, 15];
export const FUSOS = [
  'America/Sao_Paulo', 'America/Manaus', 'America/Cuiaba', 'America/Campo_Grande', 'America/Porto_Velho',
  'America/Boa_Vista', 'America/Rio_Branco', 'America/Belem', 'America/Fortaleza', 'America/Recife',
  'America/Bahia', 'America/Noronha'
];

export type Erros = Record<string, string[]>;

export interface FormAlertas {
  emailDestinatario: string;
  horariosEnvio: string[];
  fusoHorario: string;
  tipos: PreferenciaTipoAlerta[];
}

export function rotuloAntecedencia(dias: number): string {
  if (dias === 0) return 'Hoje';
  if (dias === 1) return 'Amanhã';
  return `${dias} dias antes`;
}

/** Mesmas regras do servidor, para o erro aparecer antes de salvar. Chaves iguais às do backend. */
export function validarAlertas(form: FormAlertas): Erros {
  const erros: Erros = {};
  if (form.horariosEnvio.length === 0) erros.horariosEnvio = ['Informe pelo menos um horário de envio.'];
  else if (form.horariosEnvio.length > MAXIMO_HORARIOS) erros.horariosEnvio = [`Informe no máximo ${MAXIMO_HORARIOS} horários.`];
  else {
    const invalido = form.horariosEnvio.find(h => !HORARIO_PATTERN.test(h));
    if (invalido !== undefined) erros.horariosEnvio = [`Horário inválido: "${invalido}". Use HH:mm (ex.: 07:00).`];
  }
  form.tipos.forEach((tipo, i) => {
    if (tipo.ativo && !tipo.push && !tipo.email && !tipo.tela)
      erros[`tipos[${i}].canais`] = [`${tipo.nome}: escolha pelo menos um canal ou desative o alerta.`];
    if (tipo.ativo && tipo.usaAntecedencia && tipo.antecedenciasDias.length === 0)
      erros[`tipos[${i}].antecedenciasDias`] = [`${tipo.nome}: informe pelo menos uma antecedência.`];
  });
  const email = form.emailDestinatario.trim();
  if (form.tipos.some(t => t.email) && !email) erros.emailDestinatario = ['Informe o e-mail de destino para usar o canal e-mail.'];
  else if (email && !EMAIL_PATTERN.test(email)) erros.emailDestinatario = ['E-mail de destino inválido.'];
  return erros;
}

export function paraForm(p: PreferenciasAlerta): FormAlertas {
  return {
    emailDestinatario: p.emailDestinatario ?? '',
    horariosEnvio: [...p.horariosEnvio],
    fusoHorario: p.fusoHorario,
    tipos: p.tipos.map(t => ({ ...t, antecedenciasDias: [...t.antecedenciasDias] }))
  };
}

