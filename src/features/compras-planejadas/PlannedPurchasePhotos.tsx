import { useRef, useState } from 'react';
import type { AnexoResumo } from '../../types/anexos';

type Props = {
  files: File[];
  onChange: (files: File[]) => void;
  disabled?: boolean;
  /** Fotos já salvas na compra (edição). */
  existing?: AnexoResumo[];
  existingError?: string;
  onDownloadExisting?: (anexo: AnexoResumo) => void;
};

function formatSize(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1).replace('.', ',')} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

const allowedTypes = new Set(['image/jpeg', 'image/png', 'image/webp']);

export function PlannedPurchasePhotos({ files, onChange, disabled, existing = [], existingError, onDownloadExisting }: Props) {
  const [error, setError] = useState<string>();
  const inputRef = useRef<HTMLInputElement>(null);
  return <section aria-label="Anexar fotos" className="space-y-3 rounded-2xl bg-surface-container-low p-5">
    <h3 className="font-semibold">Fotos do produto</h3>
    <p className="text-sm text-on-surface-variant">Opcional. JPEG, PNG ou WEBP, até 10 MB por foto. As fotos serão enviadas ao confirmar o planejamento.</p>
    {existingError && <p className="text-sm text-on-surface-variant">{existingError}</p>}
    {existing.length > 0 && <div className="space-y-2">
      <h4 className="text-xs font-bold uppercase tracking-widest text-on-surface-variant">Fotos já salvas ({existing.length})</h4>
      <ul className="space-y-2">
        {existing.map(anexo => <li key={anexo.id} className="flex items-center justify-between gap-3">
          <span className="min-w-0 break-all text-sm">{anexo.nomeArquivoOriginal}
            <span className="ml-2 text-xs text-on-surface-variant">{formatSize(anexo.tamanhoBytes)}</span>
          </span>
          {onDownloadExisting && <button type="button" aria-label={`Baixar foto ${anexo.nomeArquivoOriginal}`}
            className="shrink-0 text-sm text-primary underline" onClick={() => onDownloadExisting(anexo)}>Baixar</button>}
        </li>)}
      </ul>
    </div>}
    <button type="button" disabled={disabled} onClick={() => inputRef.current?.click()}
      className="rounded-xl border border-primary/40 bg-primary/10 px-4 py-2 text-sm font-semibold text-primary disabled:opacity-50">Selecionar fotos</button>
    <input ref={inputRef} aria-label="Fotos do produto" tabIndex={-1} type="file" accept="image/jpeg,image/png,image/webp" multiple disabled={disabled}
      className="sr-only" onChange={event => {
        const selected = Array.from(event.target.files ?? []);
        event.target.value = '';
        if (selected.some(file => !allowedTypes.has(file.type) || file.size === 0 || file.size > 10 * 1024 * 1024)) {
          setError('Selecione fotos JPEG, PNG ou WEBP não vazias, de até 10 MB cada.');
          return;
        }
        setError(undefined);
        onChange([...files, ...selected]);
      }} />
    {error && <p role="alert" className="text-sm text-error">{error}</p>}
    {files.length > 0 && <ul className="space-y-2">
      {files.map((file, index) => <li key={`${file.name}-${index}`} className="flex items-center justify-between gap-3">
        <span className="min-w-0 break-all text-sm">{file.name}</span>
        <button type="button" disabled={disabled} aria-label={`Remover foto ${file.name}`} className="shrink-0 text-sm text-error underline"
          onClick={() => onChange(files.filter((_, position) => position !== index))}>Remover</button>
      </li>)}
    </ul>}
  </section>;
}
