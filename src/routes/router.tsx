import { createBrowserRouter, Navigate, ScrollRestoration, type RouteObject } from 'react-router-dom';
import { registerRoutesForPreload } from './route-preload';
import { PendingCenterRoute } from './PendingCenterRoute';
import { ProtectedRoute } from './ProtectedRoute';
import { RouteErrorPage } from './RouteErrorPage';
import { RequirePapel } from './RequirePapel';
import { lazyWithRetry as lazy } from './lazy-with-retry';
import { lazyWithAntd } from './lazy-with-antd';
import { financialRouteObjects, supportRegistryRouteObjects, comprasPlanejadasRouteObjects } from './route-definitions';

const DashboardPage = lazy(() => import('../features/dashboard/pages/DashboardPage').then(m => ({ default: m.DashboardPage })));
const AppLayout = lazy(() => import('../layouts/AppLayout').then(m => ({ default: m.AppLayout })));
const AccessDeniedPage = lazy(() => import('../pages/AccessDeniedPage').then(m => ({ default: m.AccessDeniedPage })));
const LoginPage = lazy(() => import('../pages/LoginPage').then(m => ({ default: m.LoginPage })));
const FamiliaPage = lazyWithAntd(() => import('../features/familia/FamiliaPage').then(m => ({ default: m.FamiliaPage })));
const RelatoriosPage = lazy(() => import('../features/relatorios/RelatoriosPage').then(m => ({ default: m.RelatoriosPage })));
const OrcamentoPage = lazy(() => import('../features/orcamento/pages/OrcamentoPage').then(m => ({ default: m.OrcamentoPage })));
const AceitarConvitePage = lazy(() => import('../features/familia/AceitarConvitePage').then(m => ({ default: m.AceitarConvitePage })));
const NotFoundPage = lazy(() => import('./NotFoundPage').then(m => ({ default: m.NotFoundPage })));
const AuthCallbackPage = lazy(() => import('../pages/AuthCallbackPage').then(m => ({ default: m.AuthCallbackPage })));
const AgenteChatPage = lazyWithAntd(() => import('../features/agente/AgenteChatPage').then(m => ({ default: m.AgenteChatPage })));
const WhatsappVinculoPage = lazyWithAntd(() => import('../features/agente/WhatsappVinculoPage').then(m => ({ default: m.WhatsappVinculoPage })));
const ConfiguracaoLlmPage = lazy(() => import('../features/seguranca/ConfiguracaoLlmPage').then(m => ({ default: m.ConfiguracaoLlmPage })));
const PlanosPage = lazy(() => import('../features/planos/PlanosPage').then(m => ({ default: m.PlanosPage })));
const InvestimentosPage = lazy(() => import('../features/investimentos/InvestimentosPage').then(m => ({ default: m.InvestimentosPage })));
const AlertasConfigPage = lazy(() => import('../features/alertas/AlertasConfigPage').then(m => ({ default: m.AlertasConfigPage })));
const AuditoriaPage = lazy(() => import('../features/auditoria/AuditoriaPage').then(m => ({ default: m.AuditoriaPage })));
const PrivacidadePage = lazy(() => import('../features/privacidade/PrivacidadePage').then(m => ({ default: m.PrivacidadePage })));
const ManualMcpPage = lazy(() => import('../features/seguranca/ManualMcpPage').then(m => ({ default: m.ManualMcpPage })));
const ApiKeysPage = lazy(() => import('../features/seguranca/ApiKeysPage').then(m => ({ default: m.ApiKeysPage })));
const FechamentoPage = lazy(() => import('../features/fechamento/FechamentoPage').then(m => ({ default: m.FechamentoPage })));
const SimuladorCompraPage = lazy(() => import('../features/simulador/SimuladorCompraPage').then(m => ({ default: m.SimuladorCompraPage })));


export const appRoutes: RouteObject[] = [
  {
    path: '/',
    element: (
      <>
        <ProtectedRoute>
          <AppLayout />
        </ProtectedRoute>
        {/* Volta à posição anterior no "voltar" e começa no topo em tela nova (R2-FE-16). */}
        <ScrollRestoration />
      </>
    ),
    errorElement: <RouteErrorPage />,
    handle: {
      title: 'Início'
    },
    children: [
      {
        index: true,
        element: <Navigate to="/dashboard" replace />
      },
      {
        path: 'dashboard',
        element: <DashboardPage />,
        handle: {
          title: 'Dashboard'
        }
      },
      {
        path: 'orcamento',
        element: <OrcamentoPage />,
        handle: {
          title: 'Orçamento'
        }
      },
      {
        path: 'pendencias',
        element: <PendingCenterRoute />,
        handle: { title: 'Pendências financeiras' }
      },
      {
        path: 'fechamento',
        element: <FechamentoPage />,
        handle: {
          title: 'Fechamento do mês'
        }
      },
      {
        path: 'simulador-compra',
        element: <SimuladorCompraPage />,
        handle: {
          title: 'Simulador de compra'
        }
      },
      {
        path: 'relatorios',
        element: <RelatoriosPage />,
        handle: {
          title: 'Relatórios'
        }
      },
      {
        path: 'familia',
        element: <FamiliaPage />,
        handle: {
          title: 'Espaços'
        }
      },
      {
        path: 'compras-planejadas',
        handle: {
          title: 'Planejador de Compras'
        },
        children: comprasPlanejadasRouteObjects
      },
      {
        path: 'planos',
        element: <PlanosPage />,
        handle: { title: 'Planos de poupança' }
      },
      {
        path: 'investimentos',
        element: <InvestimentosPage />,
        handle: { title: 'Investimentos' }
      },
      {
        path: 'alertas',
        element: <AlertasConfigPage />,
        handle: { title: 'Notificações' }
      },
      {
        path: 'privacidade',
        element: <PrivacidadePage />,
        handle: { title: 'Privacidade e dados' }
      },
      {
        path: 'auditoria',
        element: <RequirePapel minimo="Administrador"><AuditoriaPage /></RequirePapel>,
        handle: { title: 'Auditoria' }
      },
      {
        path: 'seguranca/api-keys',
        element: <RequirePapel minimo="Membro"><ApiKeysPage /></RequirePapel>,
        handle: { title: 'Chaves de API' }
      },
      {
        path: 'seguranca/manual-mcp',
        element: <RequirePapel minimo="Membro"><ManualMcpPage /></RequirePapel>,
        handle: { title: 'Manual do MCP' }
      },
      {
        path: 'agente/chat',
        element: <AgenteChatPage />,
        handle: { title: 'Chat financeiro' }
      },
      {
        path: 'agente/whatsapp',
        element: <WhatsappVinculoPage />,
        handle: { title: 'Vínculo WhatsApp' }
      },
      {
        path: 'seguranca/llm',
        element: <ConfiguracaoLlmPage />,
        handle: { title: 'Configuração da LLM' }
      },
      ...supportRegistryRouteObjects,
      ...financialRouteObjects
    ]
  },
  {
    path: '/convite/:token',
    element: <AceitarConvitePage />,
    errorElement: <RouteErrorPage />
  },
  {
    path: '/login',
    element: <LoginPage />,
    errorElement: <RouteErrorPage />
  },
  {
    path: '/auth/callback',
    element: <AuthCallbackPage />,
    errorElement: <RouteErrorPage />
  },
  {
    path: '/acesso-negado',
    element: <AccessDeniedPage />
  },
  {
    path: '*',
    element: <NotFoundPage />
  }
];

registerRoutesForPreload(appRoutes);

export const appRouter = createBrowserRouter(appRoutes);
