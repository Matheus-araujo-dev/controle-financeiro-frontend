import { useEffect, useState } from 'react';
import { useQueries, useQueryClient } from '@tanstack/react-query';
import { Button } from '../../../components/ui/Button';
import { cadastrosApi } from '../../../services/http/cadastros-api';
import { financeiroApi } from '../../../services/http/financeiro-api';
import { getApiErrorMessage } from '../../../services/http/api-error';
import { notify } from '../../../store/notification-store';
import { useCurrentUser } from '../../../store/auth-store';
import { userScopedStorageKey } from '../../../shared/user-scoped-storage';

type Passo = { key: string; titulo: string; descricao: string; feito: boolean; acao: React.ReactNode };

const UM = { page: 1, pageSize: 1, search: '' };

/**
 * Checklist de primeiros passos (UX-W-18): num espaço novo, diz por onde começar em vez de mostrar
 * blocos zerados. Some sozinho quando conta bancária, plano de contas, forma de pagamento e o
 * primeiro lançamento existem.
 */
const MARCA_PREFIXO = 'primeiros-passos';

function lerMarca(chave: string | null) {
  if (!chave) return false;
  try {
    return localStorage.getItem(chave) === '1';
  } catch {
    return false;
  }
}

export function DashboardPrimeirosPassos() {
  const queryClient = useQueryClient();
  // Depois que os quatro passos existem, a marca por usuário/espaço evita 4 consultas
  // em toda visita ao dashboard (R2-FE-20).
  const user = useCurrentUser();
  const chaveMarca = userScopedStorageKey(MARCA_PREFIXO, user, 'concluido');
  const [concluido, setConcluido] = useState(() => lerMarca(chaveMarca));
  const [chaveLida, setChaveLida] = useState(chaveMarca);
  if (chaveLida !== chaveMarca) {
    setChaveLida(chaveMarca);
    setConcluido(lerMarca(chaveMarca));
  }
  const [criandoPlano, setCriandoPlano] = useState(false);
  const [contas, plano, formas, lancamentos] = useQueries({
    queries: [
      { queryKey: ['primeiros-passos', 'contas-bancarias'], queryFn: () => cadastrosApi.contasBancarias.listar(UM), staleTime: 300_000, enabled: !concluido },
      { queryKey: ['primeiros-passos', 'contas-gerenciais'], queryFn: () => cadastrosApi.contasGerenciais.listar(UM), staleTime: 300_000, enabled: !concluido },
      { queryKey: ['primeiros-passos', 'formas-pagamento'], queryFn: () => cadastrosApi.formasPagamento.listar(UM), staleTime: 300_000, enabled: !concluido },
      { queryKey: ['primeiros-passos', 'contas-pagar'], queryFn: () => financeiroApi.contasPagar.listar(UM), staleTime: 300_000, enabled: !concluido }
    ]
  });
  const consultas = [contas, plano, formas, lancamentos];
  const tem = (consulta: (typeof consultas)[number]) => (consulta.data?.totalItems ?? 0) > 0 || (consulta.data?.items.length ?? 0) > 0;
  const tudoFeito = consultas.every((consulta) => consulta.data && tem(consulta));
  useEffect(() => {
    if (!tudoFeito || !chaveMarca) return;
    try {
      localStorage.setItem(chaveMarca, '1');
    } catch {
      // Sem armazenamento local o card apenas volta a consultar na próxima visita.
    }
  }, [tudoFeito, chaveMarca]);
  // Só aparece com as quatro respostas: em erro ou carregando não afirma nada sobre o espaço.
  if (concluido || consultas.some((consulta) => !consulta.data)) return null;

  async function criarPlanoPadrao() {
    setCriandoPlano(true);
    try {
      const { contasCriadas } = await cadastrosApi.contasGerenciais.seedPlanoInicial();
      notify('success', 'Plano de contas criado', `${contasCriadas} categorias prontas para usar.`);
      await queryClient.invalidateQueries({ queryKey: ['primeiros-passos'] });
    } catch (error) {
      notify('error', 'Não foi possível criar o plano de contas', getApiErrorMessage(error));
    } finally {
      setCriandoPlano(false);
    }
  }

  const passos: Passo[] = [
    {
      key: 'conta',
      titulo: 'Cadastre uma conta bancária',
      descricao: 'É de onde saem e para onde vão os pagamentos.',
      feito: tem(contas),
      acao: <Button to="/contas-bancarias/novo" size="sm" variant="secondary">Nova conta bancária</Button>
    },
    {
      key: 'plano',
      titulo: 'Crie o plano de contas',
      descricao: 'As categorias (mercado, moradia, salário...) que organizam os relatórios.',
      feito: tem(plano),
      acao: (
        <Button size="sm" variant="secondary" loading={criandoPlano} onClick={() => void criarPlanoPadrao()}>
          Usar plano padrão
        </Button>
      )
    },
    {
      key: 'forma',
      titulo: 'Defina as formas de pagamento',
      descricao: 'Pix, boleto, cartão: indicam como cada conta é paga.',
      feito: tem(formas),
      acao: <Button to="/formas-pagamento/novo" size="sm" variant="secondary">Nova forma de pagamento</Button>
    },
    {
      key: 'lancamento',
      titulo: 'Registre o primeiro lançamento',
      descricao: 'Uma conta a pagar já alimenta a agenda e o fluxo de caixa.',
      feito: tem(lancamentos),
      acao: <Button to="/contas-pagar/novo" size="sm">Nova conta a pagar</Button>
    }
  ];
  const feitos = passos.filter((passo) => passo.feito).length;
  if (feitos === passos.length) return null;

  return (
    <section aria-labelledby="primeiros-passos-titulo" className="rounded-card border border-primary/20 bg-primary/5 p-4 sm:p-6">
      <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="primeiros-passos-titulo" className="font-headline text-lg font-bold text-on-surface">Primeiros passos</h2>
        <p className="text-sm text-on-surface-variant">{feitos} de {passos.length} concluídos</p>
      </div>
      <ol className="grid gap-3 md:grid-cols-2">
        {passos.map((passo) => (
          <li key={passo.key} className="flex items-start gap-3 rounded-2xl bg-surface-container-low p-3">
            <span
              aria-hidden="true"
              className={`material-symbols-outlined mt-0.5 text-xl ${passo.feito ? 'text-primary' : 'text-on-surface-variant'}`}
              style={passo.feito ? { fontVariationSettings: "'FILL' 1" } : undefined}
            >
              {passo.feito ? 'check_circle' : 'radio_button_unchecked'}
            </span>
            <div className="min-w-0 flex-1 space-y-2">
              <p className={`font-semibold ${passo.feito ? 'text-on-surface-variant line-through' : 'text-on-surface'}`}>
                {passo.titulo}
                <span className="sr-only">{passo.feito ? ' (concluído)' : ' (pendente)'}</span>
              </p>
              {!passo.feito ? (
                <>
                  <p className="text-sm text-on-surface-variant">{passo.descricao}</p>
                  {passo.acao}
                </>
              ) : null}
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}
