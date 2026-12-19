import { useId, useRef, useState } from 'react';
import { ConfirmDialog } from '../feedback/ConfirmDialog';
import { analisarCodigoPagamento, descreverTipoCodigo } from '../../shared/codigo-pagamento';
import { correspondeAConta } from '../../shared/codigo-pagamento-match';
import { AvisosExtracao, CodigoCandidatoTexto } from './CandidatosCodigoLista';
import { CopiarCodigoButton } from './CopiarCodigoButton';
import { useExtrairCodigos } from './useExtrairCodigos';

type Props = {
  value: string;
  onChange: (value: string) => void;
  onBlur?: () => void;
  /** Erro do formulário/servidor para o campo. */
  error?: string;
  /** Valor e vencimento da conta, para destacar o código do arquivo que corresponde a ela. */
  referencia?: { valor?: number | null; vencimento?: string | null };
  inputClassName?: string;
  labelClassName?: string;
  /** Texto de ajuda quando o campo está vazio. */
  ajuda?: string;
};

/**
 * Campo do código de pagamento: aceita Pix copia e cola, chave Pix ou linha digitável (colar
 * sempre funciona), mostra o tipo detectado ou o motivo do erro e lê o código de um PDF/imagem.
 */
export function CodigoPagamentoField({ value, onChange, onBlur, error, referencia, inputClassName = '', labelClassName = '', ajuda = 'Opcional. Sem código, vale a chave Pix padrão do recebedor.' }: Props) {
  const inputId = useId();
  const arquivoRef = useRef<HTMLInputElement>(null);
  const extracao = useExtrairCodigos();
  const [dialogo, setDialogo] = useState(false);
  const [escolhido, setEscolhido] = useState<string | null>(null);
  const texto = value.trim();
  const analise = texto ? analisarCodigoPagamento(texto, referencia?.vencimento ?? undefined) : null;
  const erroExibido = error ?? (analise && !analise.ok ? analise.erro : undefined);

  const abrirArquivo = async (arquivo: File | undefined) => {
    if (!arquivo) return;
    setDialogo(true);
    const lido = await extracao.ler(arquivo);
    const candidatos = lido?.candidatos ?? [];
    const correspondente = referencia ? candidatos.find((c) => correspondeAConta(c, referencia)) : undefined;
    setEscolhido((correspondente ?? candidatos[0])?.codigo ?? null);
  };

  const candidatos = extracao.resultado?.candidatos ?? [];

  return (
    <div className="space-y-1.5">
      <label htmlFor={inputId} className={labelClassName || 'text-[11px] font-bold uppercase tracking-widest text-on-surface-variant'}>
        Código de pagamento (Pix ou boleto)
      </label>
      <div className="flex gap-2">
        <input
          id={inputId}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          onBlur={() => {
            if (analise?.ok && analise.valor.codigo !== value) onChange(analise.valor.codigo);
            onBlur?.();
          }}
          placeholder="Cole o Pix copia e cola, a chave Pix ou a linha digitável"
          aria-invalid={erroExibido ? true : undefined}
          aria-describedby={`${inputId}-ajuda`}
          autoComplete="off"
          spellCheck={false}
          className={`min-w-0 flex-1 font-mono ${inputClassName}`}
        />
        {analise?.ok ? <CopiarCodigoButton codigo={analise.valor.codigo} compact /> : null}
        <button
          type="button"
          onClick={() => arquivoRef.current?.click()}
          title="Ler código de um PDF ou imagem"
          aria-label="Ler código de um PDF ou imagem"
          className="inline-flex h-10 shrink-0 items-center gap-1 rounded-xl border border-on-surface/12 bg-surface-container px-3 text-xs font-semibold text-on-surface hover:bg-surface-container-high"
        >
          <span className="material-symbols-outlined text-base leading-none" aria-hidden="true">upload_file</span>
          <span className="hidden sm:inline">PDF/imagem</span>
        </button>
        <input
          ref={arquivoRef}
          type="file"
          accept="application/pdf,image/*"
          className="hidden"
          data-testid="codigo-pagamento-arquivo"
          onChange={(event) => {
            void abrirArquivo(event.target.files?.[0]);
            event.target.value = '';
          }}
        />
      </div>
      <p id={`${inputId}-ajuda`} className={`text-xs ${erroExibido ? 'font-semibold text-error' : 'text-on-surface-variant'}`} role={erroExibido ? 'alert' : undefined}>
        {erroExibido ??
          (analise?.ok ? `${descreverTipoCodigo(analise.valor.tipo)} detectado.` : ajuda)}
      </p>

      <ConfirmDialog
        open={dialogo}
        eyebrow="Código de pagamento"
        icon="qr_code_scanner"
        title="Códigos encontrados no arquivo"
        body={extracao.carregando ? 'Lendo o arquivo...' : candidatos.length > 0 ? 'Escolha o código desta conta.' : null}
        confirmLabel="Usar código"
        confirmDisabled={!escolhido || extracao.carregando}
        loading={extracao.carregando}
        onClose={() => {
          setDialogo(false);
          extracao.limpar();
        }}
        onConfirm={() => {
          if (escolhido) onChange(escolhido);
          setDialogo(false);
          extracao.limpar();
        }}
      >
        <div className="space-y-3">
          <AvisosExtracao avisos={extracao.resultado?.avisos ?? []} erro={extracao.erro} />
          {candidatos.length > 0 ? (
            <ul className="space-y-2">
              {candidatos.map((candidato) => {
                const corresponde = referencia ? correspondeAConta(candidato, referencia) : false;
                return (
                  <li key={candidato.codigo}>
                    <label className="flex cursor-pointer items-start gap-2 rounded-xl border border-on-surface/10 p-2">
                      <input
                        type="radio"
                        name={`${inputId}-candidato`}
                        checked={escolhido === candidato.codigo}
                        onChange={() => setEscolhido(candidato.codigo ?? null)}
                        className="mt-1"
                      />
                      <span className="min-w-0 space-y-1">
                        <CodigoCandidatoTexto candidato={candidato} />
                        {corresponde ? <span className="block text-[11px] font-bold text-primary">Corresponde a esta conta (valor e vencimento)</span> : null}
                      </span>
                    </label>
                  </li>
                );
              })}
            </ul>
          ) : null}
        </div>
      </ConfirmDialog>
    </div>
  );
}
