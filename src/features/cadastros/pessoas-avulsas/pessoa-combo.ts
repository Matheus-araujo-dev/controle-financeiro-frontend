export type PessoaOptionLike = { label: string; value: string; avulsa?: boolean };

/** Avulsa só aparece na busca do combo, marcada como avulsa; no campo fica só o nome. */
export function toPessoaComboOption(opt: PessoaOptionLike) {
  return opt.avulsa
    ? { value: opt.value, label: `${opt.label} · avulsa`, displayText: opt.label, searchOnly: true }
    : { value: opt.value, label: opt.label };
}
