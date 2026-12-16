import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ComboBox } from '../../../components/forms/ComboBox';
import { PageState } from '../../../components/states/PageState';
import { Button } from '../../../components/ui/Button';
import { cadastrosApi } from '../../../services/http/cadastros-api';
import { getApiErrorMessage } from '../../../services/http/api-error';
import { loadAllPages } from '../../../shared/load-all-pages';
import { notify } from '../../../store/notification-store';
import type { MesclagemPessoa } from '../../../types/cadastros';

/** Rótulos do que a mesclagem move, na ordem exibida (só os que têm quantidade). */
const ROTULOS: Array<[keyof MesclagemPessoa, string]> = [
  ['contasPagar', 'Contas a pagar'],
  ['contasReceber', 'Contas a receber'],
  ['participacoes', 'Participações em contas divididas'],
  ['recorrencias', 'Recorrências'],
  ['planos', 'Planos'],
  ['comprasPlanejadas', 'Compras planejadas'],
  ['itensWhatsapp', 'Itens de importação do WhatsApp'],
  ['categoriasMembroPadrao', 'Categorias com membro padrão'],
  ['cartoesPadrao', 'Cartões com padrão'],
  ['itensConciliacao', 'Itens de conciliação'],
  ['memoriasEstabelecimento', 'Memórias de estabelecimento'],
  ['chavesPix', 'Chaves Pix'],
  ['contasBancarias', 'Contas bancárias com responsável'],
  ['reembolsosRecorrentes', 'Reembolsos recorrentes']
];

export function contagensMesclagem(previa: MesclagemPessoa) {
  return ROTULOS.map(([campo, rotulo]) => ({ rotulo, quantidade: Number(previa[campo]) || 0 })).filter((c) => c.quantidade > 0);
}

/**
 * Mesclar uma pessoa (avulsa ou cadastro duplicado) noutra: escolhe o destino, mostra (pela
 * simulação do backend) quantos registros de cada tipo serão movidos e os conflitos (o que fica do
 * destino e o que impede a junção) e só então confirma. Contas em fatura fechada só trocam de
 * pessoa. A origem vai para a lixeira depois de mesclada.
 */
export function MesclarPessoaPage() {
  const { id = '' } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [destinoId, setDestinoId] = useState('');

  const origem = useQuery({ queryKey: ['pessoas', 'detalhe', id], queryFn: () => cadastrosApi.pessoas.obterPorId(id), enabled: Boolean(id) });
  const destinos = useQuery({
    queryKey: ['pessoas', 'destinos-mesclagem'],
    queryFn: () => loadAllPages((page) => cadastrosApi.pessoas.listar({ page, pageSize: 200, search: '', ativo: true }))
  });
  const previa = useQuery({
    queryKey: ['pessoas', 'mesclar', id, destinoId],
    queryFn: () => cadastrosApi.pessoas.mesclar(id, destinoId, true),
    enabled: Boolean(id && destinoId),
    retry: false
  });

  const mesclar = useMutation({
    mutationFn: () => cadastrosApi.pessoas.mesclar(id, destinoId, false),
    onSuccess: async (resultado) => {
      notify('success', `"${resultado.origemNome}" mesclada em "${resultado.destinoNome}".`, `${resultado.total} registro(s) movido(s).`);
      await queryClient.invalidateQueries({ queryKey: ['pessoas'] });
      navigate('/pessoas');
    },
    onError: (erro) => notify('error', 'Não foi possível mesclar.', getApiErrorMessage(erro))
  });

  if (origem.isLoading) return <PageState state="loading" />;
  if (origem.isError || !origem.data) {
    return <PageState state="error" title="Pessoa não encontrada" subtitle="Ela pode ter sido excluída ou mesclada." />;
  }

  const opcoes = (destinos.data?.items ?? [])
    .filter((p) => p.id !== id)
    .map((p) => ({
      value: p.id,
      label: p.status === 'Avulsa' ? `${p.nome} · avulsa` : p.nome,
      displayText: p.nome,
      searchOnly: p.status === 'Avulsa'
    }));
  const contagens = previa.data ? contagensMesclagem(previa.data) : [];
  const conflitos = previa.data?.conflitos ?? [];
  const bloqueada = conflitos.some((c) => c.bloqueia);
  const avulsa = origem.data.status === 'Avulsa';

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div>
        <p className="text-xs font-black uppercase tracking-widest text-on-surface-variant">
          {avulsa ? 'Pessoa avulsa' : 'Cadastro duplicado'}
        </p>
        <h1 className="font-headline text-2xl font-bold text-on-surface">Mesclar "{origem.data.nome}"</h1>
        <p className="mt-1 text-sm text-on-surface-variant">
          Tudo o que está ligado a esta pessoa passa para a pessoa escolhida — inclusive contas em fatura fechada, sem
          mudar valor, vencimento, status ou fatura. Depois, "{origem.data.nome}" vai para a lixeira.
        </p>
      </div>

      <div className="space-y-2">
        <label className="text-xs font-black uppercase tracking-widest text-on-surface-variant" htmlFor="destino-mesclagem">
          Mesclar em
        </label>
        <ComboBox
          id="destino-mesclagem"
          aria-label="Pessoa de destino"
          placeholder="Escolha a pessoa que fica"
          value={destinoId}
          onChange={setDestinoId}
          options={opcoes}
        />
      </div>

      {destinoId ? (
        <section aria-label="O que será movido" className="space-y-3 rounded-2xl border border-on-surface/10 bg-surface-container p-4">
          {previa.isLoading ? <p className="text-sm text-on-surface-variant">Calculando o que será movido…</p> : null}
          {previa.isError ? <p role="alert" className="text-sm text-error">{getApiErrorMessage(previa.error)}</p> : null}
          {previa.data ? (
            <>
              <p className="text-sm font-bold text-on-surface">
                Será movido para "{previa.data.destinoNome}":
              </p>
              {contagens.length === 0 ? (
                <p className="text-sm text-on-surface-variant">Nenhum vínculo; a pessoa só vai para a lixeira.</p>
              ) : (
                <ul className="space-y-1 text-sm text-on-surface">
                  {contagens.map((c) => (
                    <li key={c.rotulo} className="flex justify-between gap-4">
                      <span>{c.rotulo}</span>
                      <strong>{c.quantidade}</strong>
                    </li>
                  ))}
                </ul>
              )}
              {conflitos.length > 0 ? (
                <div className="space-y-1 border-t border-on-surface/10 pt-3">
                  <p className="text-sm font-bold text-on-surface">Conflitos</p>
                  <ul className="space-y-1 text-sm">
                    {conflitos.map((c) => (
                      <li key={`${c.tipo}-${c.descricao}`} className={c.bloqueia ? 'text-error' : 'text-on-surface-variant'}>
                        {c.descricao}
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
            </>
          ) : null}
        </section>
      ) : null}

      <div className="flex flex-wrap justify-end gap-3">
        <Button variant="secondary" to="/pessoas">Cancelar</Button>
        <Button
          variant="danger"
          disabled={!previa.data || bloqueada}
          loading={mesclar.isPending}
          onClick={() => mesclar.mutate()}
        >
          Mesclar e mover {previa.data ? previa.data.total : ''} registro(s)
        </Button>
      </div>
    </div>
  );
}
