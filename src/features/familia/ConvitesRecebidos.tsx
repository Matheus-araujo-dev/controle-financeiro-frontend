import { useContext, useEffect, useState } from 'react';
import { QueryClientContext } from '@tanstack/react-query';
import { createPortal } from 'react-dom';
import axios from 'axios';
import { aceitarConviteRecebido, listarConvitesRecebidos, type ConviteRecebidoResponse } from './familia-api';
import { Button } from '../../components/ui/Button';
import { ChoiceDialog } from '../../components/feedback/ChoiceDialog';
import { getApiErrorMessage } from '../../services/http/api-error';
import { notify } from '../../store/notification-store';
import { formatDateBR } from '../../shared/date';

type ConvitesRecebidosProps = {
  /** Depois do aceite: quem usa recarrega a lista de espaços. */
  onAceito?: (convite: ConviteRecebidoResponse) => void;
  /** "Ir para este espaço": troca o espaço ativo. */
  onIrParaEspaco?: (familiaId: string) => void;
  /**
   * Onde exibir o aviso em telas estreitas (abaixo de `sm`), em vez do botão do cabeçalho, que
   * não cabe ao lado da marca em 375 px.
   */
  faixaMobile?: HTMLElement | null;
};

/**
 * Aviso de convites pendentes para o e-mail do usuário (SEG-22): o login não aceita convites
 * sozinho; aqui a pessoa vê de qual espaço é cada um e aceita explicitamente. Sem convites
 * (ou se a consulta falhar), nada é exibido.
 */
export function ConvitesRecebidos({ onAceito, onIrParaEspaco, faixaMobile }: ConvitesRecebidosProps) {
  const [pendentes, setPendentes] = useState<ConviteRecebidoResponse[]>([]);
  const [aceitos, setAceitos] = useState<ConviteRecebidoResponse[]>([]);
  const [aberto, setAberto] = useState(false);
  const [aceitando, setAceitando] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  // Opcional: fora de um QueryClientProvider (ex.: testes do shell) só o callback é avisado.
  const queryClient = useContext(QueryClientContext);

  useEffect(() => {
    let ativo = true;
    listarConvitesRecebidos()
      .then((itens) => { if (ativo) setPendentes(itens); })
      .catch(() => { if (ativo) setPendentes([]); });
    return () => { ativo = false; };
  }, []);

  const fechar = () => {
    setAberto(false);
    setAceitos([]);
    setErro(null);
  };

  const aceitar = async (convite: ConviteRecebidoResponse) => {
    if (aceitando) return;
    setAceitando(convite.id);
    setErro(null);
    try {
      await aceitarConviteRecebido(convite.id);
      setPendentes((atual) => atual.filter((item) => item.id !== convite.id));
      setAceitos((atual) => [...atual, convite]);
      notify('success', 'Convite aceito', `Você agora participa de ${convite.nomeFamilia}.`);
      // A tela "Família e espaços" usa estas consultas: o espaço novo aparece sem recarregar.
      void queryClient?.invalidateQueries({ queryKey: ['participacoes'] });
      onAceito?.(convite);
    } catch (error) {
      setErro(getApiErrorMessage(error));
      // Expirado, revogado ou de outro e-mail: não adianta tentar de novo.
      if (axios.isAxiosError(error) && error.response?.status === 404) {
        setPendentes((atual) => atual.filter((item) => item.id !== convite.id));
      }
    } finally {
      setAceitando(null);
    }
  };

  if (pendentes.length === 0 && !aberto) return null;

  const total = pendentes.length;
  const rotulo = total === 1 ? '1 convite para participar de um espaço' : `${total} convites para participar de espaços`;

  return (
    <>
      {total > 0 ? (
        <button
          type="button"
          onClick={() => setAberto(true)}
          aria-label={`Convites recebidos (${total})`}
          title="Convites recebidos"
          className="relative hidden sm:flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-primary/30 bg-surface-container text-primary transition-colors hover:border-primary focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
        >
          <span aria-hidden="true" className="material-symbols-outlined text-xl">mail</span>
          <span
            aria-hidden="true"
            className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-primary px-1 text-[11px] font-bold text-on-primary"
          >
            {total}
          </span>
        </button>
      ) : null}
      {total > 0 && faixaMobile
        ? createPortal(
            <div className="sm:hidden mb-4 flex items-center gap-3 rounded-xl border border-primary/30 bg-primary/10 px-3 py-2">
              <span aria-hidden="true" className="material-symbols-outlined text-primary">mail</span>
              <p className="min-w-0 flex-1 text-sm text-on-surface">Você tem {rotulo}.</p>
              <Button size="md" variant="secondary" onClick={() => setAberto(true)}>
                Ver
              </Button>
            </div>,
            faixaMobile
          )
        : null}
      {/* Diálogo próprio (sem o Modal do antd, que entrava no carregamento inicial — R2-FE-06). O
          portal tira o overlay de dentro do header, cujo backdrop-filter prenderia o `fixed`. */}
      {createPortal(
      <ChoiceDialog
        open={aberto}
        onClose={fechar}
        closeLabel="Fechar"
        icon="mail"
        title="Convites recebidos"
        description="Convites para participar de outros espaços. Aceite apenas os que você reconhece."
      >
        <div className="mb-6 max-h-[50dvh] overflow-y-auto">
        {erro ? (
          <p role="alert" className="mb-3 rounded-lg border border-error/40 bg-error/10 px-3 py-2 text-sm text-error">
            {erro}
          </p>
        ) : null}
        <ul className="divide-y divide-on-surface/5">
          {pendentes.map((convite) => (
            <li key={convite.id} className="flex flex-wrap items-center gap-3 py-3">
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold text-on-surface">{convite.nomeFamilia}</p>
                <p className="text-xs text-on-surface-variant">
                  {convite.papel} · expira em {formatDateBR(convite.expiraEmUtc)}
                </p>
              </div>
              <Button
                size="md"
                loading={aceitando === convite.id}
                disabled={Boolean(aceitando)}
                onClick={() => void aceitar(convite)}
                aria-label={`Aceitar convite para ${convite.nomeFamilia}`}
              >
                Aceitar
              </Button>
            </li>
          ))}
          {aceitos.map((convite) => (
            <li key={convite.id} className="flex flex-wrap items-center gap-3 py-3">
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold text-on-surface">{convite.nomeFamilia}</p>
                <p className="text-xs text-primary">Convite aceito</p>
              </div>
              {onIrParaEspaco ? (
                <Button
                  size="md"
                  variant="secondary"
                  onClick={() => onIrParaEspaco(convite.familiaId)}
                  aria-label={`Ir para ${convite.nomeFamilia}`}
                >
                  Ir para o espaço
                </Button>
              ) : null}
            </li>
          ))}
        </ul>
        {pendentes.length === 0 && aceitos.length === 0 ? (
          <p className="py-4 text-center text-sm text-on-surface-variant">Nenhum convite pendente.</p>
        ) : null}
        </div>
      </ChoiceDialog>,
      document.body
      )}
    </>
  );
}
