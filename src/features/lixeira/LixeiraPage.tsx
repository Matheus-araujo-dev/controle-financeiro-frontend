import { useCallback, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { AppDataTable } from '../../components/data/AppDataTable';
import { BarraLote } from '../../components/data/BarraLote';
import { useSelecaoLote } from '../../components/data/useSelecaoLote';
import { IconActionButton } from '../../components/data/IconActionButton';
import { LoteDialog } from '../../components/feedback/LoteDialog';
import { FilterCard, FilterField, ListPageShell, SelectFilter } from '../../components/layout';
import { loteApi, type ItemLixeira, type LoteResponse, type TipoLixeira } from '../../services/http/lote-api';
import { formatCurrencyBRL } from '../../shared/currency';
import { avisarComDesfazer } from '../../shared/desfazer';
import { getApiErrorMessage } from '../../services/http/api-error';

const TIPO_LIXEIRA_ROTULO: Record<TipoLixeira, string> = {
  conta_pagar: 'Conta a pagar',
  conta_receber: 'Conta a receber',
  item_fatura: 'Item de fatura',
  pessoa: 'Pessoa',
  categoria: 'Categoria',
  recorrencia: 'Recorrência'
};

type LinhaLixeira = ItemLixeira & { chave: string };

const chaveDe = (item: ItemLixeira) => `${item.tipo}:${item.id}`;
const chaveDaLinha = (linha: LinhaLixeira) => linha.chave;

function formatarDataHora(valor: string) {
  const data = new Date(valor);
  return Number.isNaN(data.getTime()) ? valor : data.toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
}

/** Itens excluídos nos últimos 30 dias, por tipo, com restauração individual ou em lote. */
export function LixeiraPage() {
  const queryClient = useQueryClient();
  const [tipo, setTipo] = useState<TipoLixeira | ''>('');
  const [pagina, setPagina] = useState(1);
  const [tamanhoPagina, setTamanhoPagina] = useState(20);
  const [restaurando, setRestaurando] = useState<LinhaLixeira[] | null>(null);

  const { data, isFetching, error, refetch } = useQuery({
    queryKey: ['lixeira', tipo, pagina, tamanhoPagina],
    queryFn: () => loteApi.listarLixeira({ tipo: tipo || undefined, pagina, tamanhoPagina })
  });

  const linhas: LinhaLixeira[] = (data?.itens ?? []).map((item) => ({ ...item, chave: chaveDe(item) }));
  const getLabel = useCallback((linha: LinhaLixeira) => linha.descricao, []);
  const { selection, itens: selecionadas, limpar } = useSelecaoLote<LinhaLixeira>({ getLabel, getKey: chaveDaLinha });

  const recarregar = () => {
    void queryClient.invalidateQueries();
  };

  const executar = (simular: boolean) =>
    loteApi.restaurar((restaurando ?? []).map((linha) => ({ tipo: linha.tipo, id: linha.id })), { simular });

  const concluido = (resultado: LoteResponse) => {
    limpar();
    recarregar();
    if (resultado.ok > 0) avisarComDesfazer(`${resultado.ok} item(ns) restaurado(s).`, resultado.operacaoId, recarregar);
  };

  return (
    <ListPageShell
      filters={
        <FilterCard onClear={tipo ? () => { setTipo(''); setPagina(1); } : undefined} activeCount={tipo ? 1 : 0}>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <FilterField label="Tipo">
              <SelectFilter
                ariaLabel="Tipo"
                options={[{ label: 'Todos', value: '' }, ...Object.entries(TIPO_LIXEIRA_ROTULO).map(([value, label]) => ({ label, value }))]}
                value={tipo}
                onChange={(next) => { setTipo(next as TipoLixeira | ''); setPagina(1); limpar(); }}
              />
            </FilterField>
          </div>
          <p className="mt-3 text-xs text-on-surface-variant">Os itens ficam na lixeira por 30 dias e depois são apagados definitivamente.</p>
        </FilterCard>
      }
    >
      <AppDataTable<LinhaLixeira>
        rowKey="chave"
        ariaLabel="Itens na lixeira"
        loading={isFetching}
        errorMessage={error ? getApiErrorMessage(error) : undefined}
        emptyMessage="A lixeira está vazia."
        onRetry={() => void refetch()}
        dataSource={linhas}
        selection={selection}
        columns={[
          {
            title: 'Item',
            dataIndex: 'descricao',
            key: 'descricao',
            mobileRole: 'title',
            render: (value: string, linha: LinhaLixeira) => (
              <div>
                <div className="text-sm font-bold text-on-surface">{value}</div>
                <div className="text-[11px] text-on-surface-variant">
                  {TIPO_LIXEIRA_ROTULO[linha.tipo]}
                  {linha.dependentes > 0 ? ` · leva junto ${linha.dependentes} item(ns)` : ''}
                </div>
              </div>
            )
          },
          {
            title: 'Valor',
            dataIndex: 'valor',
            key: 'valor',
            align: 'right',
            mobileRole: 'value',
            render: (value: number | null | undefined) => <span className="text-sm text-on-surface">{value == null ? '—' : formatCurrencyBRL(value)}</span>
          },
          {
            title: 'Excluído em',
            dataIndex: 'excluidoEmUtc',
            key: 'excluidoEmUtc',
            mobileRole: 'date',
            render: (value: string) => <span className="text-sm text-on-surface-variant">{formatarDataHora(value)}</span>
          },
          {
            title: 'Restam',
            dataIndex: 'diasRestantes',
            key: 'diasRestantes',
            align: 'center',
            mobileRole: 'status',
            render: (value: number) => (
              <span className={`text-sm font-semibold ${value <= 3 ? 'text-error' : 'text-on-surface-variant'}`}>
                {value} {value === 1 ? 'dia' : 'dias'}
              </span>
            )
          },
          {
            title: 'Ações',
            key: 'acoes',
            width: 80,
            align: 'right',
            render: (_value, linha: LinhaLixeira) => (
              <IconActionButton
                label="Restaurar"
                icon={<span aria-hidden="true" className="material-symbols-outlined text-lg">undo</span>}
                onClick={() => setRestaurando([linha])}
              />
            )
          }
        ]}
        pagination={{
          current: data?.pagina ?? pagina,
          pageSize: data?.tamanhoPagina ?? tamanhoPagina,
          total: data?.total ?? 0,
          showSizeChanger: true,
          onChange: (page, size) => { setPagina(page); setTamanhoPagina(size); }
        }}
      />

      <BarraLote
        quantidade={selecionadas.length}
        rotulo="lixeira"
        onLimpar={limpar}
        acoes={[{
          key: 'restaurar',
          label: 'Restaurar selecionados',
          icon: 'undo',
          variant: 'primary',
          onClick: () => setRestaurando(selecionadas)
        }]}
      />

      <LoteDialog
        open={restaurando !== null && restaurando.length > 0}
        titulo="Restaurar da lixeira"
        acao="Restaurar"
        rotulos={(restaurando ?? []).map((linha) => `${TIPO_LIXEIRA_ROTULO[linha.tipo]}: ${linha.descricao}`)}
        executar={executar}
        onClose={() => setRestaurando(null)}
        onConcluido={concluido}
      />
    </ListPageShell>
  );
}

export default LixeiraPage;
