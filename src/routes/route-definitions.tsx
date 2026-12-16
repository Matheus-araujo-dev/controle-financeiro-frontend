import type React from 'react';
import { Navigate, type RouteObject } from 'react-router-dom';
import { lazyWithRetry as lazy } from './lazy-with-retry';
import { lazyWithAntd } from './lazy-with-antd';

// Os `module-config` de cadastros e de financeiro (colunas, schemas zod, chamadas de API) só são
// baixados junto com a tela que os usa: importados aqui em cima, iam inteiros para o chunk de
// entrada (R2-FE-06). Cada cadastro tem um componente de lista e um de formulário; "novo" e
// ":id" usam o mesmo, como antes.
type CadastrosConfigs = typeof import('../features/cadastros/module-config');
type CadastroConfigName = 'pessoasModuleConfig' | 'formasPagamentoModuleConfig' | 'contasBancariasModuleConfig' | 'cartoesModuleConfig' | 'contasGerenciaisModuleConfig';

function cadastroListPage(name: CadastroConfigName) {
  return lazy(async () => {
    const [page, configs] = await Promise.all([
      import('../features/cadastros/MasterDataListPage'),
      import('../features/cadastros/module-config') as Promise<CadastrosConfigs>
    ]);
    const Page = page.MasterDataListPage as (props: { config: unknown }) => React.ReactNode;
    const config = configs[name];
    return { default: () => <Page config={config} /> };
  });
}

function cadastroFormPage(name: CadastroConfigName) {
  return lazy(async () => {
    const [page, configs] = await Promise.all([
      import('../features/cadastros/MasterDataFormPage'),
      import('../features/cadastros/module-config') as Promise<CadastrosConfigs>
    ]);
    const Page = page.MasterDataFormPage as (props: { config: unknown }) => React.ReactNode;
    const config = configs[name];
    return { default: () => <Page config={config} /> };
  });
}

function contaFormPage(name: 'contasPagarModuleConfig' | 'contasReceberModuleConfig') {
  return lazy(async () => {
    const [page, configs] = await Promise.all([
      import('../features/financeiro/FinancialAccountFormPage'),
      import('../features/financeiro/module-config')
    ]);
    const Page = page.FinancialAccountFormPage;
    const config = configs[name];
    return { default: () => <Page config={config} /> };
  });
}

const PessoasListPage = cadastroListPage('pessoasModuleConfig');
const PessoasFormPage = cadastroFormPage('pessoasModuleConfig');
const FormasPagamentoListPage = cadastroListPage('formasPagamentoModuleConfig');
const FormasPagamentoFormPage = cadastroFormPage('formasPagamentoModuleConfig');
const ContasBancariasListPage = cadastroListPage('contasBancariasModuleConfig');
const ContasBancariasFormPage = cadastroFormPage('contasBancariasModuleConfig');
const CartoesListPage = cadastroListPage('cartoesModuleConfig');
const CartoesFormPage = cadastroFormPage('cartoesModuleConfig');
const ContasGerenciaisListPage = cadastroListPage('contasGerenciaisModuleConfig');
const ContasGerenciaisFormPage = cadastroFormPage('contasGerenciaisModuleConfig');
const ContaPagarFormPage = contaFormPage('contasPagarModuleConfig');
const ContaReceberFormPage = contaFormPage('contasReceberModuleConfig');

const ComprasPlanejadasListPage = lazy(() => import('../features/compras-planejadas/ComprasPlanejadasListPage').then((m) => ({ default: m.ComprasPlanejadasListPage })));
const NovaCompraPlanejadaPage = lazy(() => import('../features/compras-planejadas/NovaCompraPlanejadaPage').then((m) => ({ default: m.NovaCompraPlanejadaPage })));
const RealizarCompraPlanejadaPage = lazy(() => import('../features/compras-planejadas/RealizarCompraPlanejadaPage').then((m) => ({ default: m.RealizarCompraPlanejadaPage })));
// Faturas, importação e conciliação ainda usam componentes do antd.
const ConciliacaoFaturaPage = lazyWithAntd(() => import('../features/conciliacao/ConciliacaoFaturaPage').then(m => ({ default: m.ConciliacaoFaturaPage })));
const FaturaDetailPage = lazyWithAntd(() => import('../features/financeiro/FaturaDetailPage').then((m) => ({ default: m.FaturaDetailPage })));
const FaturasPage = lazyWithAntd(() => import('../features/financeiro/FaturasPage').then((m) => ({ default: m.FaturasPage })));
const MovimentacoesWorkspacePage = lazy(() => import('../features/financeiro/MovimentacoesWorkspacePage').then((m) => ({ default: m.MovimentacoesWorkspacePage })));
const ImportacaoWhatsappDetailPage = lazyWithAntd(() => import('../features/importacoes-whatsapp/ImportacaoWhatsappDetailPage').then((m) => ({ default: m.ImportacaoWhatsappDetailPage })));
const ImportacoesWhatsappPage = lazy(() => import('../features/importacoes-whatsapp/ImportacoesWhatsappPage').then((m) => ({ default: m.ImportacoesWhatsappPage })));
const RecurrenceListPage = lazy(() => import('../features/financeiro/RecurrenceListPage'));
const RecurrenceDetailPage = lazy(() => import('../features/financeiro/RecurrenceDetailPage'));
const ReembolsoRecorrenteDetailPage = lazy(() => import('../features/financeiro/ReembolsoRecorrenteDetailPage'));
const MovimentacaoDetailPage = lazy(() => import('../features/financeiro/MovimentacaoDetailPage'));
const AgendaPage = lazy(() => import('../features/agenda/AgendaPage'));
const LixeiraPage = lazy(() => import('../features/lixeira/LixeiraPage'));
const MesclarPessoaPage = lazy(() => import('../features/cadastros/pessoas-avulsas/MesclarPessoaPage').then((m) => ({ default: m.MesclarPessoaPage })));
const RevisaoPessoasPage = lazy(() => import('../features/cadastros/pessoas-avulsas/RevisaoPessoasPage').then((m) => ({ default: m.RevisaoPessoasPage })));
const PessoaResumoFinanceiroPage = lazy(() => import('../features/cadastros/PessoaResumoFinanceiroPage').then((m) => ({ default: m.PessoaResumoFinanceiroPage })));
const ConciliacaoListPage = lazyWithAntd(() => import('../features/conciliacao/ConciliacaoListPage'));
const ConciliacaoDetailPage = lazyWithAntd(() => import('../features/conciliacao/ConciliacaoDetailPage'));


export const supportRegistryRouteObjects: RouteObject[] = [
  {
    path: 'pessoas',
    element: <PessoasListPage />,
    handle: {
      title: 'Pessoas'
    }
  },
  {
    path: 'pessoas/revisao',
    element: <RevisaoPessoasPage />,
    handle: {
      title: 'Revisar pessoas'
    }
  },
  {
    path: 'pessoas/:id/mesclar',
    element: <MesclarPessoaPage />,
    handle: {
      title: 'Mesclar pessoa'
    }
  },
  {
    path: 'pessoas/novo',
    element: <PessoasFormPage />,
    handle: {
      title: 'Nova pessoa'
    }
  },
  {
    path: 'pessoas/:id',
    element: <PessoasFormPage />,
    handle: {
      title: 'Detalhe de pessoa'
    }
  },
  {
    path: 'formas-pagamento',
    element: <FormasPagamentoListPage />,
    handle: {
      title: 'Formas de pagamento'
    }
  },
  {
    path: 'formas-pagamento/novo',
    element: <FormasPagamentoFormPage />,
    handle: {
      title: 'Nova forma de pagamento'
    }
  },
  {
    path: 'formas-pagamento/:id',
    element: <FormasPagamentoFormPage />,
    handle: {
      title: 'Detalhe de forma de pagamento'
    }
  },
  {
    path: 'contas-bancarias',
    element: <ContasBancariasListPage />,
    handle: {
      title: 'Contas bancárias'
    }
  },
  {
    path: 'contas-bancarias/novo',
    element: <ContasBancariasFormPage />,
    handle: {
      title: 'Nova conta bancária'
    }
  },
  {
    path: 'contas-bancarias/:id',
    element: <ContasBancariasFormPage />,
    handle: {
      title: 'Detalhe de conta bancária'
    }
  },
  {
    path: 'cartoes',
    element: <CartoesListPage />,
    handle: {
      title: 'Cartões'
    }
  },
  {
    path: 'cartoes/novo',
    element: <CartoesFormPage />,
    handle: {
      title: 'Novo cartão'
    }
  },
  {
    path: 'cartoes/:id',
    element: <CartoesFormPage />,
    handle: {
      title: 'Detalhe de cartão'
    }
  },
  {
    path: 'contas-gerenciais',
    element: <ContasGerenciaisListPage />,
    handle: {
      title: 'Contas gerenciais'
    }
  },
  {
    path: 'contas-gerenciais/novo',
    element: <ContasGerenciaisFormPage />,
    handle: {
      title: 'Nova conta gerencial'
    }
  },
  {
    path: 'contas-gerenciais/:id',
    element: <ContasGerenciaisFormPage />,
    handle: {
      title: 'Detalhe de conta gerencial'
    }
  },
  {
    path: 'pessoas/:id/resumo-financeiro',
    element: <PessoaResumoFinanceiroPage />,
    handle: {
      title: 'Resumo financeiro'
    }
  }];

export const comprasPlanejadasRouteObjects: RouteObject[] = [
  {
    index: true,
    element: <ComprasPlanejadasListPage />,
    handle: {
      title: 'Planejador de compras'
    }
  },
  {
    path: 'novo',
    element: <NovaCompraPlanejadaPage />,
    handle: {
      title: 'Nova compra planejada'
    }
  },
  {
    path: ':id',
    element: <NovaCompraPlanejadaPage />,
    handle: {
      title: 'Editar compra planejada'
    }
  },
  {
    path: ':id/realizar',
    element: <RealizarCompraPlanejadaPage />,
    handle: {
      title: 'Realizar compra planejada'
    }
  }
];

export const financialRouteObjects: RouteObject[] = [
  {
    path: 'contas-pagar',
    element: <MovimentacoesWorkspacePage initialTab="pagar" />,
    handle: {
      title: 'Contas a pagar'
    }
  },
  {
    path: 'contas-pagar/novo',
    element: <ContaPagarFormPage />,
    handle: {
      title: 'Nova conta a pagar'
    }
  },
  {
    path: 'contas-pagar/:id',
    element: <ContaPagarFormPage />,
    handle: {
      title: 'Detalhe de conta a pagar'
    }
  },
  {
    path: 'contas-receber',
    element: <MovimentacoesWorkspacePage initialTab="receber" />,
    handle: {
      title: 'Contas a receber'
    }
  },
  {
    path: 'contas-receber/novo',
    element: <ContaReceberFormPage />,
    handle: {
      title: 'Nova conta a receber'
    }
  },
  {
    path: 'contas-receber/:id',
    element: <ContaReceberFormPage />,
    handle: {
      title: 'Detalhe de conta a receber'
    }
  },
  {
    path: 'movimentacoes',
    element: <MovimentacoesWorkspacePage initialTab="extrato" />,
    handle: {
      title: 'Movimentações'
    }
  },
  {
    path: 'movimentacoes/:id',
    element: <MovimentacaoDetailPage />,
    handle: {
      title: 'Detalhes da movimentação'
    }
  },
  {
    path: 'faturas',
    element: <FaturasPage />,
    handle: {
      title: 'Faturas'
    }
  },
  {
    path: 'faturas/:id',
    element: <FaturaDetailPage />,
    handle: {
      title: 'Detalhe da fatura'
    }
  },
  {
    path: 'faturas/:id/conciliar',
    element: <ConciliacaoFaturaPage />,
    handle: { title: 'Revisar fatura' }
  },
  {
    // Destino do "Compartilhar" do sistema (share_target). O service worker intercepta o POST e
    // redireciona; quem chega aqui por GET (sem o worker ativo) cai na lista com o aviso.
    path: 'faturas/compartilhar',
    element: <Navigate to="/faturas?compartilhado=0" replace />,
    handle: { title: 'Importar fatura' }
  },
  {
    path: 'importacoes-whatsapp',
    element: <ImportacoesWhatsappPage />,
    handle: {
      title: 'Importações WhatsApp'
    }
  },
  {
    path: 'importacoes-whatsapp/:id',
    element: <ImportacaoWhatsappDetailPage />,
    handle: {
      title: 'Revisão da importação'
    }
  },
  {
    path: 'recorrencias',
    element: <RecurrenceListPage />,
    handle: {
      title: 'Gestão de recorrências'
    }
  },
  {
    path: 'recorrencias/reembolso/:grupoId',
    element: <ReembolsoRecorrenteDetailPage />,
    handle: {
      title: 'Reembolso recorrente'
    }
  },
  {
    path: 'recorrencias/:id',
    element: <RecurrenceDetailPage />,
    handle: {
      title: 'Detalhe de recorrência'
    }
  },
  {
    path: 'lixeira',
    element: <LixeiraPage />,
    handle: {
      title: 'Lixeira'
    }
  },
  {
    path: 'agenda',
    element: <AgendaPage />,
    handle: {
      title: 'Agenda financeira'
    }
  },
  {
    path: 'conciliacoes',
    element: <ConciliacaoListPage />,
    handle: {
      title: 'Conciliação bancária'
    }
  },
  {
    path: 'conciliacoes/:id',
    element: <ConciliacaoDetailPage />,
    handle: {
      title: 'Detalhe da conciliação'
    }
  }];
