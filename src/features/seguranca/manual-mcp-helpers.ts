import type { CampoManual, GrupoIndiceManual } from '../../types/manual-mcp';

export type LinhaCampo = CampoManual & { caminho: string };

/** Achata os campos de cada item do lote como `itens[].campo`. */
export function achatarCampos(campos: CampoManual[], prefixo = ''): LinhaCampo[] {
  return campos.flatMap((campo) => {
    const caminho = `${prefixo}${campo.nome}`;
    const linha: LinhaCampo = { ...campo, caminho };
    return campo.itens?.length ? [linha, ...achatarCampos(campo.itens, `${caminho}[].`)] : [linha];
  });
}

/** Busca por nome, resumo ou título do grupo, sem diferenciar acentos e maiúsculas. */
export function filtrarIndice(grupos: GrupoIndiceManual[], termo: string): GrupoIndiceManual[] {
  const normalizar = (texto: string) => texto.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const busca = normalizar(termo.trim());
  if (!busca) return grupos;
  return grupos
    .map((grupo) => {
      if (normalizar(grupo.titulo).includes(busca)) return grupo;
      const ferramentas = grupo.ferramentas.filter(
        (f) => normalizar(f.ferramenta).includes(busca) || normalizar(f.ferramenta.replace(/_/g, ' ')).includes(busca) || normalizar(f.resumo).includes(busca)
      );
      return { ...grupo, ferramentas };
    })
    .filter((grupo) => grupo.ferramentas.length > 0);
}

