import { isPendingCenterEnabled } from './feature-flags';
import { temPapel, type PapelFamilia } from '../security/papel';

export type NavItem = {
  key: string;
  label: string;
  icon?: string;
  aliases?: string[];
  /** SEG-09: papel mínimo no espaço ativo para ver o item (o backend continua sendo a barreira). */
  papelMinimo?: PapelFamilia;
};

export type NavGroup = {
  key: string;
  label: string;
  items: NavItem[];
};

export const navigationStructure: NavGroup[] = [
  {
    key: 'geral',
    label: 'Geral',
    items: [
      { key: '/dashboard', label: 'Dashboard' },
      { key: '/orcamento', label: 'Orçamento' },
      { key: '/relatorios', label: 'Relatórios' },
      { key: '/agenda', label: 'Agenda' },
      ...(isPendingCenterEnabled() ? [{ key: '/pendencias', label: 'Pendências' }] : []),
      { key: '/fechamento', label: 'Fechamento' }
    ]
  },
  {
    key: 'lancamentos',
    label: 'Lançamentos',
    items: [
      { key: '/movimentacoes', label: 'Movimentações', aliases: ['/contas-pagar', '/contas-receber'] },
      { key: '/recorrencias', label: 'Recorrências' },
      { key: '/faturas', label: 'Faturas' },
      { key: '/importacoes-whatsapp', label: 'Importações WhatsApp' },
      { key: '/conciliacoes', label: 'Conciliações' }
    ]
  },
  {
    key: 'cadastros',
    label: 'Cadastros',
    items: [
      { key: '/pessoas', label: 'Pessoas' },
      { key: '/formas-pagamento', label: 'Formas de pagamento' },
      { key: '/contas-bancarias', label: 'Contas bancárias' },
      { key: '/cartoes', label: 'Cartões' },
      { key: '/contas-gerenciais', label: 'Contas gerenciais' }
    ]
  },
  {
    key: 'planejamento',
    label: 'Planejamento',
    items: [
      { key: '/planos', label: 'Planos de poupança' },
      { key: '/investimentos', label: 'Investimentos' },
      { key: '/compras-planejadas', label: 'Planejador de compras' },
      { key: '/simulador-compra', label: 'Simulador de compra' },
    ]
  },
  {
    key: 'agente',
    label: 'Agente IA',
    items: [
      { key: '/agente/chat', label: 'Chat financeiro' },
      { key: '/agente/whatsapp', label: 'Vínculo WhatsApp' }
    ]
  },
  {
    key: 'conta',
    label: 'Conta',
    items: [
      { key: '/seguranca/llm', label: 'Configuração da LLM' },
      { key: '/familia', label: 'Espaços' },
      { key: '/alertas', label: 'Notificações' },
      // Visualizador só lê: criar e revogar chaves é escrita (PapelEscritaFilter).
      { key: '/seguranca/api-keys', label: 'Chaves de API', papelMinimo: 'Membro' }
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
