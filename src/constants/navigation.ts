import { isPendingCenterEnabled } from './feature-flags';
import { temPapel, type PapelFamilia } from '../security/papel';

export type NavItem = {
  key: string;
  label: string;
  /** Nome do ícone Material Symbols (UX-W-16: todo item tem o seu). */
  icon: string;
  aliases?: string[];
  /** SEG-09: papel mínimo no espaço ativo para ver o item (o backend continua sendo a barreira). */
  papelMinimo?: PapelFamilia;
};

export type NavGroup = {
  key: string;
  label: string;
  items: NavItem[];
  /** No drawer mobile o grupo começa recolhido (menos itens na lista). */
  collapsedByDefault?: boolean;
  /** Grupo exibido no menu do avatar, não na sidebar/drawer (PROD-04). */
  inUserMenu?: boolean;
};

export const navigationStructure: NavGroup[] = [
  {
    key: 'geral',
    label: 'Geral',
    items: [
      { key: '/dashboard', label: 'Dashboard', icon: 'dashboard' },
      { key: '/orcamento', label: 'Orçamento', icon: 'savings' },
      { key: '/relatorios', label: 'Relatórios', icon: 'monitoring' },
      { key: '/agenda', label: 'Agenda', icon: 'calendar_month' },
      ...(isPendingCenterEnabled() ? [{ key: '/pendencias', label: 'Pendências', icon: 'task_alt' }] : []),
      { key: '/fechamento', label: 'Fechamento', icon: 'fact_check' }
    ]
  },
  {
    key: 'lancamentos',
    label: 'Lançamentos',
    items: [
      { key: '/movimentacoes', label: 'Movimentações', icon: 'swap_horiz', aliases: ['/contas-pagar', '/contas-receber'] },
      { key: '/recorrencias', label: 'Recorrências', icon: 'sync' },
      { key: '/faturas', label: 'Faturas', icon: 'receipt_long' },
      { key: '/importacoes-whatsapp', label: 'Importações WhatsApp', icon: 'chat' },
      { key: '/conciliacoes', label: 'Conciliações', icon: 'compare_arrows' },
      { key: '/lixeira', label: 'Lixeira', icon: 'delete' }
    ]
  },
  {
    key: 'cadastros',
    label: 'Cadastros',
    collapsedByDefault: true,
    items: [
      { key: '/pessoas', label: 'Pessoas', icon: 'group' },
      { key: '/formas-pagamento', label: 'Formas de pagamento', icon: 'wallet' },
      { key: '/contas-bancarias', label: 'Contas bancárias', icon: 'account_balance' },
      { key: '/cartoes', label: 'Cartões', icon: 'credit_card' },
      { key: '/contas-gerenciais', label: 'Contas gerenciais', icon: 'account_tree' }
    ]
  },
  {
    key: 'planejamento',
    label: 'Planejamento',
    items: [
      { key: '/planos', label: 'Planos de poupança', icon: 'savings' },
      { key: '/investimentos', label: 'Investimentos', icon: 'trending_up' },
      { key: '/compras-planejadas', label: 'Planejador de compras', icon: 'shopping_cart' },
      { key: '/simulador-compra', label: 'Simulador de compra', icon: 'calculate' },
    ]
  },
  {
    key: 'agente',
    label: 'Agente IA',
    items: [
      { key: '/agente/chat', label: 'Chat financeiro', icon: 'smart_toy' },
      { key: '/agente/whatsapp', label: 'Vínculo WhatsApp', icon: 'phone_iphone' }
    ]
  },
  {
    key: 'conta',
    label: 'Conta',
    inUserMenu: true,
    items: [
      { key: '/seguranca/llm', label: 'Configuração da LLM', icon: 'psychology' },
      { key: '/familia', label: 'Espaços', icon: 'diversity_3' },
      { key: '/alertas', label: 'Notificações', icon: 'notifications' },
      // Visualizador só lê: criar e revogar chaves é escrita (PapelEscritaFilter).
      { key: '/seguranca/api-keys', label: 'Chaves de API', icon: 'vpn_key', papelMinimo: 'Membro' },
      { key: '/seguranca/manual-mcp', label: 'Manual do MCP', icon: 'help', papelMinimo: 'Membro' },
      // Exportar e excluir os próprios dados é direito de qualquer membro, inclusive visualizador.
      { key: '/privacidade', label: 'Privacidade e dados', icon: 'policy' },
      // Consulta geral da trilha: só administrador (GET /auditoria exige [ApenasAdministrador]).
      { key: '/auditoria', label: 'Auditoria', icon: 'history', papelMinimo: 'Administrador' }
    ]
  }
];

export const navigationItems = navigationStructure.flatMap(g => g.items);

/** Menu visível para o papel atual: some o item sem permissão e o grupo que ficar vazio. */
export function navigationForPapel(papel: string | null | undefined): NavGroup[] {
  return navigationStructure
    .map((group) => ({ ...group, items: group.items.filter((item) => !item.papelMinimo || temPapel(papel, item.papelMinimo)) }))
    .filter((group) => group.items.length > 0);
}
