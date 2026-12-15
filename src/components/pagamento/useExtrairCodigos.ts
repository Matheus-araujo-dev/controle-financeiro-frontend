import { useState } from 'react';
import { codigosPagamentoApi, type ExtrairCodigosResultado } from '../../services/http/codigos-pagamento-api';
import { getApiErrorMessage } from '../../services/http/api-error';
import { ehImagem, ehPdf, lerQrCodes } from '../../shared/ler-qr-codes';

export const TAMANHO_MAXIMO_ARQUIVO = 10 * 1024 * 1024;

/**
 * Lê os códigos de um PDF ou imagem: QR Codes no navegador e texto do PDF no servidor. Erros
 * ficam em `erro` para a tela mostrar (nada fica só na resposta da rede).
 */
export function useExtrairCodigos() {
  const [carregando, setCarregando] = useState(false);
  const [resultado, setResultado] = useState<ExtrairCodigosResultado | null>(null);
  const [erro, setErro] = useState<string | null>(null);

  const limpar = () => {
    setResultado(null);
    setErro(null);
  };

  const ler = async (arquivo: File): Promise<ExtrairCodigosResultado | null> => {
    limpar();
    if (!ehPdf(arquivo) && !ehImagem(arquivo)) {
      setErro('Envie um PDF ou uma imagem (foto/print do boleto ou do QR Code).');
      return null;
    }
    if (arquivo.size > TAMANHO_MAXIMO_ARQUIVO) {
      setErro('O arquivo deve ter no máximo 10 MB.');
      return null;
    }
    setCarregando(true);
    try {
      const avisos: string[] = [];
      let qrCodes: string[] = [];
      try {
        qrCodes = await lerQrCodes(arquivo);
      } catch {
        avisos.push('Não foi possível procurar QR Code no arquivo; os códigos impressos em texto ainda foram lidos.');
      }
      if (ehImagem(arquivo) && qrCodes.length === 0) {
        const vazio = { candidatos: [], avisos: [...avisos, 'Nenhum QR Code encontrado na imagem. Cole o Pix ou a linha digitável manualmente.'] };
        setResultado(vazio);
        return vazio;
      }
      const lido = await codigosPagamentoApi.extrair(ehPdf(arquivo) ? arquivo : null, qrCodes);
      const final = { candidatos: lido.candidatos, avisos: [...avisos, ...lido.avisos] };
      setResultado(final);
      return final;
    } catch (error) {
      setErro(getApiErrorMessage(error));
      return null;
    } finally {
      setCarregando(false);
    }
  };

  return { ler, carregando, resultado, erro, limpar };
}
