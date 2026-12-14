import { useCallback, useEffect, useId, useRef, useState, type DragEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { ACCEPT_FATURA, MAX_PDF_FATURA_MB } from '../../services/http/conciliacao-fatura-api';
import { getApiErrorMessage } from '../../services/http/api-error';
import type { ImportacaoFatura } from '../../types/conciliacao-fatura';
import { ImportarFaturaFilaItem } from './ImportarFaturaFila';
import { lerArquivosCompartilhados } from './importar-fatura-compartilhada';
import { rotaRevisaoFatura, useImportarFatura } from './useImportarFatura';

function temArquivos(event: DragEvent) {
  return Array.from(event.dataTransfer?.types ?? []).includes('Files');
}

type Props = {
  /** Dentro de uma fatura: força a fatura e usa o layout enxuto. */
  faturaId?: string;
  cartaoId?: string;
  variant?: 'padrao' | 'compacta';
  /** A tela foi aberta pelo "Compartilhar" do sistema: busca os arquivos recebidos pelo service worker. */
  receberCompartilhados?: boolean;
  /** Chamado depois de ler os arquivos compartilhados (a página limpa o parâmetro da URL). */
  onCompartilhadosLidos?: () => void;
  /** Leva o foco para a área de envio ao abrir (atalho "Importar fatura"). */
  focarAoAbrir?: boolean;
  intervaloMs?: number;
};

/**
 * Entrada única de "Importar fatura": arrastar, clicar ou colar um ou vários arquivos, sem
 * nenhum campo antes do envio. Cartão e fatura são detectados pelo servidor; senha e escolha
 * de cartão só aparecem quando o servidor pede. Com um arquivo só, a tela segue direto para a
 * revisão quando o processamento termina.
 */
export function ImportarFaturaDropzone({
  faturaId,
  cartaoId,
  variant = 'padrao',
  receberCompartilhados = false,
  onCompartilhadosLidos,
  focarAoAbrir = false,
  intervaloMs
}: Props) {
  const navigate = useNavigate();
  const input = useRef<HTMLInputElement>(null);
  const botao = useRef<HTMLButtonElement>(null);
  const ajuda = useId();
  const [arrastando, setArrastando] = useState(false);
  const [aviso, setAviso] = useState('');
  const profundidade = useRef(0);

  const abrirRevisao = useCallback(
    (importacao: ImportacaoFatura) => {
      if (importacao.faturaId && importacao.conciliacaoId) navigate(rotaRevisaoFatura(importacao.faturaId, importacao.conciliacaoId));
    },
    [navigate]
  );

  const { fila, adicionar, retomar, cancelar, remover, reenviar } = useImportarFatura({
    faturaId,
    cartaoId,
    intervaloMs,
    onConcluida: (importacao, { acompanhado, totalNaFila }) => {
      // Um arquivo só, acompanhado nesta tela: vai direto para a revisão. Com vários, o usuário escolhe.
      if (acompanhado && totalNaFila === 1) {
        removerPorId(importacao.id);
        abrirRevisao(importacao);
      }
    }
  });
  const filaRef = useRef(fila);
  useEffect(() => {
    filaRef.current = fila;
  });
  function removerPorId(id: string) {
    const item = filaRef.current.find((x) => x.id === id);
    if (item) remover(item.chave);
  }

  const receber = useCallback(
    (lista: FileList | File[] | null | undefined) => {
      const arquivos = Array.from(lista ?? []);
      if (!arquivos.length) return;
      setAviso('');
      adicionar(arquivos);
    },
    [adicionar]
  );

  // Colar (Ctrl+V) um arquivo copiado do gerenciador de arquivos ou do e-mail.
  useEffect(() => {
    function onPaste(event: ClipboardEvent) {
      const arquivos = Array.from(event.clipboardData?.files ?? []);
      if (!arquivos.length) return;
      event.preventDefault();
      receber(arquivos);
    }
    document.addEventListener('paste', onPaste);
    return () => document.removeEventListener('paste', onPaste);
  }, [receber]);

  // Arquivos vindos do "Compartilhar" do sistema (PWA instalado).
  const compartilhadosLidos = useRef(false);
  useEffect(() => {
    if (!receberCompartilhados || compartilhadosLidos.current) return;
    compartilhadosLidos.current = true;
    lerArquivosCompartilhados()
      .then((arquivos) => {
        if (arquivos.length) receber(arquivos);
        else setAviso('Não encontramos o arquivo compartilhado. Escolha a fatura abaixo.');
      })
      .catch((error: unknown) => setAviso(`Não foi possível abrir o arquivo compartilhado: ${getApiErrorMessage(error)}`))
      .finally(() => onCompartilhadosLidos?.());
  }, [receberCompartilhados, receber, onCompartilhadosLidos]);

  useEffect(() => {
    if (focarAoAbrir) botao.current?.focus();
  }, [focarAoAbrir]);

  function onDragEnter(event: DragEvent) {
    if (!temArquivos(event)) return;
    event.preventDefault();
    profundidade.current += 1;
    setArrastando(true);
  }
  function onDragLeave(event: DragEvent) {
    if (!temArquivos(event)) return;
    profundidade.current = Math.max(0, profundidade.current - 1);
    if (profundidade.current === 0) setArrastando(false);
  }
  function onDrop(event: DragEvent) {
    if (!temArquivos(event)) return;
    event.preventDefault();
    profundidade.current = 0;
    setArrastando(false);
    receber(event.dataTransfer.files);
  }

  const compacta = variant === 'compacta';
  return (
    <section
      aria-label="Importar fatura"
      className="space-y-3"
      onDragEnter={onDragEnter}
      onDragOver={(event) => {
        if (temArquivos(event)) event.preventDefault();
      }}
      onDragLeave={onDragLeave}
      onDrop={onDrop}
    >
      <input
        ref={input}
        type="file"
        multiple
        hidden
        accept={ACCEPT_FATURA}
        aria-label="Arquivos da fatura"
        onChange={(event) => {
          receber(event.target.files);
          event.target.value = '';
        }}
      />
      <button
        ref={botao}
        type="button"
        aria-describedby={ajuda}
        onClick={() => input.current?.click()}
        className={`flex w-full items-center gap-4 rounded-2xl border-2 border-dashed text-left transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/50 ${
          compacta ? 'px-4 py-3' : 'px-4 py-4 sm:px-5 sm:py-6'
        } ${arrastando ? 'border-primary bg-primary/10' : 'border-on-surface/15 bg-surface-container-low hover:border-primary/50 hover:bg-primary/5'}`}
      >
        <span
          aria-hidden="true"
          className={`grid shrink-0 place-items-center rounded-2xl bg-primary/10 text-primary ${compacta ? 'size-10' : 'size-12 sm:size-14'}`}
        >
          <span className={`material-symbols-outlined ${compacta ? 'text-2xl' : 'text-3xl'}`}>upload_file</span>
        </span>
        <span className="min-w-0 flex-1">
          <span className={`block font-headline font-bold text-on-surface ${compacta ? 'text-sm' : 'text-lg'}`}>
            {arrastando ? 'Solte para importar' : compacta ? 'Importar o arquivo desta fatura' : 'Importar fatura'}
          </span>
          <span id={ajuda} className="mt-0.5 block text-sm text-on-surface-variant">
            {compacta ? (
              'Arraste, clique ou cole o PDF, CSV ou OFX do banco.'
            ) : (
              <>
                <span className="sm:hidden">Toque para escolher o PDF, CSV ou OFX do banco. O cartão e a fatura são identificados pelo arquivo.</span>
                <span className="hidden sm:inline">
                  Arraste o PDF, CSV ou OFX do banco, clique para escolher ou cole (Ctrl+V). Pode enviar vários de uma vez: o cartão e a fatura são
                  identificados pelo arquivo.
                </span>
              </>
            )}
          </span>
          {!compacta && (
            <span className="mt-1 block text-xs text-on-surface-variant">
              PDF de até {MAX_PDF_FATURA_MB} MB · a senha só é pedida se o arquivo for protegido
            </span>
          )}
        </span>
      </button>
      {aviso && (
        <p role="alert" className="text-sm text-warning">
          {aviso}
        </p>
      )}
      {fila.length > 0 && (
        <ul className="space-y-2" aria-label="Arquivos enviados">
          {fila.map((item) => (
            <ImportarFaturaFilaItem
              key={item.chave}
              item={item}
              onRetomar={(chave, dados) => void retomar(chave, dados)}
              onCancelar={(chave) => void cancelar(chave)}
              onRemover={remover}
              onReenviar={reenviar}
              onRevisar={(importacao) => {
                remover(item.chave);
                abrirRevisao(importacao);
              }}
            />
          ))}
        </ul>
      )}
    </section>
  );
}
