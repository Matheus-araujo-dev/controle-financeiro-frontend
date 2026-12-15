/**
 * Lê QR Codes (Pix copia e cola) de um PDF ou imagem no navegador: o PDF é renderizado página a
 * página com pdf.js e cada imagem passa pelo jsQR. As bibliotecas são carregadas sob demanda.
 */
export const MAXIMO_PAGINAS_QR = 10;

type Imagem = { data: Uint8ClampedArray; width: number; height: number };

async function decodificar(imagem: Imagem): Promise<string | null> {
  const { default: jsQR } = await import('jsqr');
  return jsQR(imagem.data, imagem.width, imagem.height)?.data ?? null;
}

function canvas2d(width: number, height: number) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const contexto = canvas.getContext('2d', { willReadFrequently: true });
  if (!contexto) throw new Error('Navegador sem suporte a canvas.');
  return { canvas, contexto };
}

async function qrDaImagem(arquivo: File): Promise<string[]> {
  const bitmap = await createImageBitmap(arquivo);
  const { contexto } = canvas2d(bitmap.width, bitmap.height);
  contexto.drawImage(bitmap, 0, 0);
  const texto = await decodificar(contexto.getImageData(0, 0, bitmap.width, bitmap.height));
  return texto ? [texto] : [];
}

async function qrDoPdf(arquivo: File): Promise<string[]> {
  const pdfjs = await import('pdfjs-dist');
  pdfjs.GlobalWorkerOptions.workerSrc = new URL('pdfjs-dist/build/pdf.worker.min.mjs', import.meta.url).toString();
  const documento = await pdfjs.getDocument({ data: new Uint8Array(await arquivo.arrayBuffer()) }).promise;
  const achados: string[] = [];
  for (let numero = 1; numero <= Math.min(documento.numPages, MAXIMO_PAGINAS_QR); numero++) {
    const pagina = await documento.getPage(numero);
    const viewport = pagina.getViewport({ scale: 2 });
    const { canvas, contexto } = canvas2d(Math.ceil(viewport.width), Math.ceil(viewport.height));
    await pagina.render({ canvas, canvasContext: contexto, viewport }).promise;
    const texto = await decodificar(contexto.getImageData(0, 0, canvas.width, canvas.height));
    if (texto) achados.push(texto);
  }
  await documento.cleanup();
  return achados;
}

export function ehPdf(arquivo: File): boolean {
  return arquivo.type === 'application/pdf' || arquivo.name.toLowerCase().endsWith('.pdf');
}

export function ehImagem(arquivo: File): boolean {
  return arquivo.type.startsWith('image/');
}

/** QR Codes do arquivo; falha de leitura vira lista vazia (o texto do PDF ainda é lido no servidor). */
export async function lerQrCodes(arquivo: File): Promise<string[]> {
  if (ehImagem(arquivo)) return qrDaImagem(arquivo);
  if (ehPdf(arquivo)) return qrDoPdf(arquivo);
  return [];
}
