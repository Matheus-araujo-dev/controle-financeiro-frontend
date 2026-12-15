import type { TipoEntidadeAuditoria } from '../../types/auditoria';

/**
 * Tela de detalhe de cada entidade auditada. Transferência não tem tela própria: abre a lista de
 * movimentações. Entidade excluída não tem para onde ir.
 */
export function rotaDaEntidade(tipo: string, id: string): string | null {
  switch (tipo as TipoEntidadeAuditoria) {
    case 'contas-pagar':
    case 'contas-receber':
    case 'pessoas':
    case 'contas-gerenciais':
    case 'recorrencias':
    case 'faturas':
    case 'cartoes':
    case 'contas-bancarias':
    case 'formas-pagamento':
      return `/${tipo}/${id}`;
    case 'transferencias':
      return '/movimentacoes';
    default:
      return null;
  }
}

/** Ícone Material Symbols da origem (canal) da alteração. */
export function iconeOrigem(origem: string | null | undefined): string {
  switch (origem) {
    case 'Tela':
      return 'person';
    case 'Mcp':
      return 'link';
    case 'Assistente':
      return 'smart_toy';
    case 'Integracao':
      return 'vpn_key';
    case 'ImportacaoFatura':
      return 'receipt_long';
    case 'ImportacaoWhatsapp':
      return 'chat';
    case 'Recorrencia':
      return 'autorenew';
    default:
      return 'tune';
  }
}

/** Cor e ícone do selo da ação no histórico. */
export function acaoColor(acao: string): string {
  if (acao === 'Criação' || acao === 'Liquidação' || acao === 'Reativação' || acao === 'Restauração') return 'bg-primary/20 text-primary border-primary/30';
  if (acao === 'Estorno' || acao === 'Inativação') return 'bg-warning/20 text-warning border-warning/30';
  if (acao === 'Exclusão' || acao === 'Cancelamento' || acao === 'Envio à lixeira') return 'bg-error/20 text-error border-error/30';
  return 'bg-on-surface/8 text-on-surface-variant border-on-surface/10';
}

export function acaoIcon(acao: string): string {
  if (acao === 'Criação') return 'add_circle';
  if (acao === 'Liquidação') return 'check_circle';
  if (acao === 'Estorno') return 'undo';
  if (acao === 'Exclusão' || acao === 'Cancelamento') return 'cancel';
  if (acao === 'Inativação') return 'block';
  if (acao === 'Reativação' || acao === 'Restauração') return 'undo';
  if (acao === 'Envio à lixeira') return 'delete';
  return 'edit';
}
