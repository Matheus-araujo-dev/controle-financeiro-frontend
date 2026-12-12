import { isPendingCenterEnabled } from './feature-flags';

export type NavItem = {
  key: string;
  label: string;
  icon?: string;
  aliases?: string[];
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
      { key: '/seguranca/api-keys', label: 'Chaves de API' }
    ]
  }
];

export const navigationItems = navigationStructure.flatMap(g => g.items);
