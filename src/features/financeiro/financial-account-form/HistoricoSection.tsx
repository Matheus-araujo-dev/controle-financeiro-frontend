import { HistoricoAuditoria } from '../../auditoria/HistoricoAuditoria';

type Props = {
  id: string;
  tipoConta: 'contasPagar' | 'contasReceber';
};

/** Histórico da conta: usa a trilha de auditoria genérica (com origem e nomes resolvidos). */
export function HistoricoSection({ id, tipoConta }: Props) {
  return <HistoricoAuditoria tipo={tipoConta === 'contasPagar' ? 'contas-pagar' : 'contas-receber'} id={id} />;
}
