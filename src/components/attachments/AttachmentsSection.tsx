import { useId, useState, type DragEvent } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  PaperClipOutlined,
  DownloadOutlined,
  DeleteOutlined,
  FileTextOutlined,
  FilePdfOutlined,
  FileImageOutlined
} from '@ant-design/icons';
import { Button } from '../ui/Button';
import { ConfirmDialog } from '../feedback/ConfirmDialog';
import { useMediaQuery } from '../../hooks/useMediaQuery';
import { anexosApi } from '../../services/http/anexos-api';
import { useNotificationStore } from '../../store/notification-store';
import type { TipoEntidadeAnexo, AnexoResumo } from '../../types/anexos';

const MAX_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB

const ACCEPTED_TYPES = [
  'application/pdf',
  'image/jpeg',
  'image/png',
  'image/webp',
  'text/plain'
];

// `image/*` deixa o celular oferecer a câmera além da galeria/arquivos (UX-W-31).
const ACCEPT_EXTENSIONS = '.pdf,.jpg,.jpeg,.png,.webp,.txt,image/*';

interface AttachmentsSectionProps {
  tipoEntidade: TipoEntidadeAnexo;
  entidadeId: string | undefined | null;
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function formatDate(isoString: string): string {
  return new Intl.DateTimeFormat('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  }).format(new Date(isoString));
}

function getFileIcon(mimeType: string) {
  if (mimeType === 'application/pdf') return <FilePdfOutlined className="text-error" />;
  if (mimeType.startsWith('image/')) return <FileImageOutlined className="text-primary" />;
  return <FileTextOutlined className="text-on-surface-variant" />;
}

export function AttachmentsSection({ tipoEntidade, entidadeId }: AttachmentsSectionProps) {
  const queryClient = useQueryClient();
  const push = useNotificationStore((s) => s.push);
  const inputId = useId();
  const touch = useMediaQuery('(pointer: coarse)');
  // "confirmando" (diálogo aberto) e "excluindo" (requisição em andamento) são estados separados:
  // antes o id era limpo logo após `mutate` e o loading nunca aparecia.
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [dragOver, setDragOver] = useState(false);

  const queryKey = ['anexos', tipoEntidade, entidadeId];

  const { data: anexos = [], isLoading, isError } = useQuery({
    queryKey,
    queryFn: () => anexosApi.listar(tipoEntidade, entidadeId!),
    enabled: !!entidadeId
  });

  const uploadMutation = useMutation({
    mutationFn: (arquivo: File) => anexosApi.enviar(tipoEntidade, entidadeId!, arquivo),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey });
      push({ level: 'success', title: 'Anexo enviado com sucesso' });
    },
    onError: () => {
      push({ level: 'error', title: 'Erro ao enviar anexo' });
    }
  });

  const deleteMutation = useMutation({
    mutationFn: (anexoId: string) => anexosApi.excluir(tipoEntidade, entidadeId!, anexoId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey });
      push({ level: 'success', title: 'Anexo excluído com sucesso' });
    },
    onError: () => {
      push({ level: 'error', title: 'Erro ao excluir anexo' });
    },
    onSettled: () => setConfirmId(null)
  });

  function handleDownload(anexo: AnexoResumo) {
    anexosApi.baixar(anexo.id, anexo.nomeArquivo).catch(() => {
      push({ level: 'error', title: 'Erro ao baixar anexo' });
    });
  }

  function enviar(file: File | undefined) {
    if (!file) return;
    if (!ACCEPTED_TYPES.includes(file.type)) {
      push({ level: 'error', title: 'Tipo de arquivo não permitido', description: 'Envie arquivos PDF, JPEG, PNG, WEBP ou TXT.' });
      return;
    }
    if (file.size > MAX_SIZE_BYTES) {
      push({ level: 'error', title: 'Arquivo muito grande', description: 'O tamanho máximo permitido é 10 MB.' });
      return;
    }
    uploadMutation.mutate(file);
  }

  function handleDrop(event: DragEvent<HTMLLabelElement>) {
    event.preventDefault();
    setDragOver(false);
    if (uploadMutation.isPending) return;
    enviar(event.dataTransfer.files?.[0]);
  }

  if (!entidadeId) {
    return (
      <div className="rounded-card border border-on-surface/10 bg-surface-container p-6 text-center">
        <PaperClipOutlined className="mb-2 text-2xl text-on-surface-variant" />
        <p className="text-sm text-on-surface-variant">
          Salve o registro antes de anexar arquivos
        </p>
      </div>
    );
  }

  return (
    <div className="rounded-card border border-on-surface/10 bg-surface-container-low p-4 sm:p-5">
      <h3 className="mb-4 flex items-center gap-2 font-headline text-base font-bold text-on-surface">
        <PaperClipOutlined aria-hidden="true" />
        Anexos
      </h3>

      <label
        htmlFor={inputId}
        onDragOver={(event) => { event.preventDefault(); setDragOver(true); }}
        onDragLeave={() => setDragOver(false)}
        onDrop={handleDrop}
        className={`mb-4 flex min-h-24 cursor-pointer flex-col items-center justify-center gap-1 rounded-control border-2 border-dashed px-4 py-5 text-center transition-colors focus-within:outline-2 focus-within:outline-primary ${
          dragOver ? 'border-primary bg-primary/10' : 'border-on-surface/15 hover:border-primary/50 hover:bg-primary/5'
        } ${uploadMutation.isPending ? 'pointer-events-none opacity-60' : ''}`}
      >
        <input
          id={inputId}
          type="file"
          className="sr-only"
          accept={ACCEPT_EXTENSIONS}
          disabled={uploadMutation.isPending}
          aria-label="Anexar arquivo"
          onChange={(event) => {
            enviar(event.target.files?.[0]);
            event.target.value = '';
          }}
        />
        <span aria-hidden="true" className="material-symbols-outlined text-3xl text-primary">
          {uploadMutation.isPending ? 'hourglass_top' : 'upload_file'}
        </span>
        <span className="text-sm font-semibold text-on-surface">
          {uploadMutation.isPending ? 'Enviando…' : touch ? 'Toque para anexar (arquivo ou foto)' : 'Arraste um arquivo ou clique para selecionar'}
        </span>
        <span className="text-xs text-on-surface-variant">PDF, JPEG, PNG, WEBP ou TXT (máx. 10 MB)</span>
      </label>

      {isLoading && (
        <p role="status" className="flex items-center justify-center gap-2 py-6 text-sm text-on-surface-variant">
          <span aria-hidden="true" className="inline-block h-4 w-4 animate-spin rounded-full border-2 border-primary border-r-transparent motion-reduce:animate-none" />
          Carregando anexos…
        </p>
      )}

      {isError && (
        <p role="alert" className="py-4 text-center text-sm text-error">
          Não foi possível carregar os anexos.
        </p>
      )}

      {!isLoading && !isError && anexos.length === 0 && (
        <p className="py-4 text-center text-sm text-on-surface-variant">
          Nenhum anexo ainda.
        </p>
      )}

      {anexos.length > 0 && (
        <ul className="space-y-2">
          {anexos.map((anexo) => (
            <li
              key={anexo.id}
              className="flex items-center gap-3 rounded-control border border-on-surface/5 bg-surface-container px-3 py-2"
            >
              <span aria-hidden="true" className="text-lg">{getFileIcon(anexo.mimeType)}</span>

              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-on-surface" title={anexo.nomeArquivo}>
                  {anexo.nomeArquivo}
                </p>
                <p className="text-xs text-on-surface-variant">
                  {formatFileSize(anexo.tamanhoBytes)} &middot; {formatDate(anexo.criadoEmUtc)}
                  {anexo.origem === 'Whatsapp' && (
                    <span className="ml-1 rounded bg-primary/10 px-1.5 py-0.5 text-[10px] text-primary">
                      WhatsApp
                    </span>
                  )}
                </p>
              </div>

              <div className="flex items-center gap-1">
                <Button
                  variant="ghost"
                  size="sm"
                  className="max-lg:!min-h-11 max-lg:!min-w-11"
                  icon={<DownloadOutlined />}
                  title="Baixar"
                  aria-label={`Baixar ${anexo.nomeArquivo}`}
                  onClick={() => handleDownload(anexo)}
                />
                <Button
                  variant="ghost"
                  size="sm"
                  className="max-lg:!min-h-11 max-lg:!min-w-11"
                  icon={<DeleteOutlined />}
                  title="Excluir"
                  aria-label={`Excluir ${anexo.nomeArquivo}`}
                  onClick={() => setConfirmId(anexo.id)}
                  loading={deleteMutation.isPending && deleteMutation.variables === anexo.id}
                />
              </div>
            </li>
          ))}
        </ul>
      )}

      <ConfirmDialog
        open={!!confirmId}
        title="Excluir anexo"
        icon="delete"
        body="Tem certeza que deseja excluir este anexo? Esta ação não pode ser desfeita."
        confirmLabel="Excluir"
        confirmVariant="danger"
        loading={deleteMutation.isPending}
        onClose={() => { if (!deleteMutation.isPending) setConfirmId(null); }}
        onConfirm={() => { if (confirmId) deleteMutation.mutate(confirmId); }}
      />
    </div>
  );
}
