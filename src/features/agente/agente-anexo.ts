// Mesmos limites do backend (`LimitesAnexoAgente`): validar antes evita esperar o upload para falhar.
const MEGABYTE = 1024 * 1024;
const EXTENSOES_IMAGEM_OU_AUDIO = /\.(jpe?g|png|gif|webp|bmp|ogg|mp3|wav|m4a|aac|flac|wma|opus|webm)$/i;

export function validarTamanhoAnexo(arquivo: { name: string; size: number }): string | null {
  const imagemOuAudio = EXTENSOES_IMAGEM_OU_AUDIO.test(arquivo.name);
  const limite = (imagemOuAudio ? 10 : 20) * MEGABYTE;
  if (arquivo.size <= limite) return null;
  return `O arquivo é grande demais para o assistente: o limite para ${imagemOuAudio ? 'imagens e áudios' : 'documentos'} é de ${limite / MEGABYTE} MB.`;
}
