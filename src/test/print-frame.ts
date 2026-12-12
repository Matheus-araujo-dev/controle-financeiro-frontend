/** HTML do relatório montado pelo `openInWindow` (iframe oculto de impressão), ou null se não houver. */
export function printFrameHtml(): string | null {
  return document.querySelector('iframe[data-print-frame]')?.getAttribute('srcdoc') ?? null;
}

export function clearPrintFrames(): void {
  document.querySelectorAll('iframe[data-print-frame]').forEach((frame) => frame.remove());
}
