import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AxiosError, AxiosHeaders } from 'axios';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { conciliacaoFaturaApi } from '../../services/http/conciliacao-fatura-api';
import { useAuthStore } from '../../store/auth-store';
import type { ImportacaoFatura } from '../../types/conciliacao-fatura';
import { ImportarFaturaDropzone } from './ImportarFaturaDropzone';
import { lerArquivosCompartilhados } from './importar-fatura-compartilhada';
import { IMPORTACOES_FATURA_PREFIX } from './useImportarFatura';

vi.mock('../../services/http/conciliacao-fatura-api', async (original) => {
  const real = await original<typeof import('../../services/http/conciliacao-fatura-api')>();
  return { ...real, conciliacaoFaturaApi: { enviar: vi.fn(), obterImportacao: vi.fn(), retomar: vi.fn(), cancelarImportacao: vi.fn() } };
});
vi.mock('./importar-fatura-compartilhada', () => ({ lerArquivosCompartilhados: vi.fn() }));

const api = vi.mocked(conciliacaoFaturaApi);
const CHAVE = `${IMPORTACOES_FATURA_PREFIX}:u1:sem-espaco:geral`;
const pdf = (nome = 'nubank.pdf') => new File(['%PDF'], nome, { type: 'application/pdf' });
const erroHttp = (status: number, message: string) =>
  new AxiosError(message, 'ERR', undefined, undefined, { status, data: { message }, statusText: '', headers: {}, config: { headers: new AxiosHeaders() } });

function importacao(extra: Partial<ImportacaoFatura> = {}): ImportacaoFatura {
  return {
    id: 'imp1', status: 'processando', etapa: 'fila', nomeArquivo: 'nubank.pdf', faturaId: null, conciliacaoId: null, cartaoDetectado: null,
    criterioCartao: null, vencimentoDetectado: null, vencimentoInferido: false, faturaCriada: false, sessaoReutilizada: false, statusFatura: null,
    totalItens: 0, leituraParcial: false, diferencaLeitura: null, ambiguidade: null, erro: null, avisos: [],
    criadoEmUtc: '2026-04-06T12:00:00Z', atualizadoEmUtc: '2026-04-06T12:00:00Z', ...extra
  } as ImportacaoFatura;
}
const concluida = (extra: Partial<ImportacaoFatura> = {}) =>
  importacao({
    status: 'concluida', etapa: 'concluida', faturaId: 'fat1', conciliacaoId: 'sess1', totalItens: 5, vencimentoDetectado: '2026-04-20',
    cartaoDetectado: { id: 'card1', nome: 'Nubank', bandeira: 'Mastercard', numeroFinal: '4242', pagadorPadraoId: null }, ...extra
  });

function Onde() {
  const location = useLocation();
  return <p data-testid="onde">{location.pathname + location.search}</p>;
}

function montar(props: Partial<Parameters<typeof ImportarFaturaDropzone>[0]> = {}) {
  const queryClient = new QueryClient();
  const invalidar = vi.spyOn(queryClient, 'invalidateQueries');
  const view = render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={['/faturas']}>
        <Routes>
          <Route path="*" element={<><ImportarFaturaDropzone intervaloMs={5} {...props} /><Onde /></>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>
  );
  return { ...view, invalidar };
}

const seletor = () => screen.getByLabelText('Arquivos da fatura');
const onde = () => screen.getByTestId('onde').textContent;

beforeEach(() => {
  vi.resetAllMocks();
  window.localStorage.clear();
  useAuthStore.setState({ currentUser: { userId: 'u1', displayName: 'Ana' } });
});
afterEach(() => useAuthStore.setState({ currentUser: null }));

describe('entrada única de importação', () => {
  it('não pede nada antes do envio e abre o seletor ao clicar', async () => {
    montar();
    expect(screen.getByRole('region', { name: 'Importar fatura' })).toBeInTheDocument();
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/senha/i)).not.toBeInTheDocument();
    const clique = vi.spyOn(seletor(), 'click');
    await userEvent.click(screen.getByRole('button', { name: /Importar fatura/ }));
    expect(clique).toHaveBeenCalled();
    expect(seletor()).toHaveAttribute('multiple');
  });

  it('envia, acompanha as etapas e segue direto para a revisão', async () => {
    api.enviar.mockResolvedValue(importacao());
    api.obterImportacao
      .mockResolvedValueOnce(importacao({ etapa: 'leitura' }))
      .mockResolvedValueOnce(importacao({ etapa: 'sugestoes' }))
      .mockResolvedValue(concluida());
    const { invalidar } = montar();
    await userEvent.upload(seletor(), pdf());
    expect(api.enviar).toHaveBeenCalledWith(expect.any(File), { faturaId: undefined, cartaoId: undefined });
    expect(await screen.findByText(/Lendo os lançamentos/)).toBeInTheDocument();
    await waitFor(() => expect(onde()).toBe('/faturas/fat1/conciliar?sessao=sess1'));
    expect(invalidar).toHaveBeenCalledWith({ queryKey: ['faturas'] });
    expect(screen.queryByRole('list', { name: 'Arquivos enviados' })).not.toBeInTheDocument();
    expect(window.localStorage.getItem(CHAVE)).toBeNull();
  });

  it('mostra em que etapa o processamento está', async () => {
    api.enviar.mockResolvedValue(importacao({ etapa: 'deteccao' }));
    api.obterImportacao.mockReturnValue(new Promise(() => undefined));
    montar();
    await userEvent.upload(seletor(), pdf());
    expect(await screen.findByRole('status')).toHaveTextContent('Identificando o cartão e a fatura…');
    const etapas = within(screen.getByRole('list', { name: 'Etapas do processamento' })).getAllByRole('listitem');
    expect(etapas.map((li) => li.getAttribute('aria-current'))).toEqual([null, null, 'step', null]);
    expect(etapas[0]).toHaveTextContent('Na fila (concluída)');
  });

  it('dentro de uma fatura força a fatura no envio', async () => {
    api.enviar.mockResolvedValue(concluida());
    montar({ faturaId: 'fat9', cartaoId: 'card9', variant: 'compacta' });
    expect(screen.getByText('Importar o arquivo desta fatura')).toBeInTheDocument();
    await userEvent.upload(seletor(), pdf());
    expect(api.enviar).toHaveBeenCalledWith(expect.any(File), { faturaId: 'fat9', cartaoId: 'card9' });
    await waitFor(() => expect(onde()).toBe('/faturas/fat1/conciliar?sessao=sess1'));
  });

  it('aceita arrastar vários arquivos, envia um por vez e deixa o usuário escolher qual revisar', async () => {
    const pendentes: Array<(v: ImportacaoFatura) => void> = [];
    api.enviar.mockImplementation(() => new Promise((resolve) => pendentes.push(resolve)));
    montar();
    const area = screen.getByRole('region', { name: 'Importar fatura' });
    const arquivos = [pdf('a.pdf'), pdf('b.pdf'), new File(['x'], 'foto.png')];
    const dataTransfer = { types: ['Files'], files: arquivos };
    fireEvent.dragEnter(area, { dataTransfer });
    expect(screen.getByText('Solte para importar')).toBeInTheDocument();
    fireEvent.dragOver(area, { dataTransfer });
    fireEvent.dragLeave(area, { dataTransfer });
    expect(screen.queryByText('Solte para importar')).not.toBeInTheDocument();
    fireEvent.dragEnter(area, { dataTransfer: { types: ['text/plain'], files: [] } });
    expect(screen.queryByText('Solte para importar')).not.toBeInTheDocument();
    fireEvent.drop(area, { dataTransfer });

    const itens = within(screen.getByRole('list', { name: 'Arquivos enviados' })).getAllByRole('listitem');
    expect(itens).toHaveLength(3);
    expect(within(itens[2]).getByRole('alert')).toHaveTextContent('Envie a fatura em PDF, CSV ou OFX.');
    await waitFor(() => expect(api.enviar).toHaveBeenCalledTimes(1));
    expect(within(itens[1]).getByText(/Aguardando o envio do arquivo anterior/)).toBeInTheDocument();
    await act(async () => pendentes[0](concluida({ id: 'impA', nomeArquivo: 'a.pdf' })));
    await waitFor(() => expect(api.enviar).toHaveBeenCalledTimes(2));
    await act(async () => pendentes[1](concluida({ id: 'impB', nomeArquivo: 'b.pdf', conciliacaoId: 'sessB', sessaoReutilizada: true, leituraParcial: true, diferencaLeitura: -12.4, avisos: ['Duas páginas ilegíveis.'] })));

    // Com mais de um arquivo a tela não navega sozinha.
    expect(onde()).toBe('/faturas');
    expect(screen.getAllByText(/Nubank · Mastercard · final 4242 · vencimento 20\/04\/2026 · 5 lançamentos/)).toHaveLength(2);
    expect(screen.getByText('Revisão reaberta')).toBeInTheDocument();
    expect(screen.getByText(/Leitura parcial: diferença de R\$\s?12,40/)).toBeInTheDocument();
    expect(screen.getByText('Duas páginas ilegíveis.')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Tirar foto.png da lista' }));
    await userEvent.click(screen.getAllByRole('button', { name: 'Revisar agora' })[1]);
    expect(onde()).toBe('/faturas/fat1/conciliar?sessao=sessB');
  });

  it('aceita colar um arquivo', async () => {
    api.enviar.mockReturnValue(new Promise(() => undefined));
    montar();
    fireEvent.paste(document, { clipboardData: { files: [] } });
    expect(api.enviar).not.toHaveBeenCalled();
    fireEvent.paste(document, { clipboardData: { files: [pdf('colado.pdf')] } });
    expect(await screen.findByText('colado.pdf')).toBeInTheDocument();
    expect(await screen.findByText('Enviando o arquivo…')).toBeInTheDocument();
  });
});

describe('estados que pedem ação', () => {
  it('cartão ambíguo: escolhe um candidato e retoma sem reenviar o arquivo', async () => {
    api.enviar.mockResolvedValue(importacao());
    api.obterImportacao.mockResolvedValueOnce(
      importacao({
        status: 'aguardandoCartao', etapa: 'deteccao',
        ambiguidade: {
          motivo: 'variosCartoes', mensagem: 'Mais de um cartão combina com este arquivo.', finaisNoArquivo: ['4242', '9911'],
          cartoes: [
            { id: 'card1', nome: 'Nubank', bandeira: 'Mastercard', numeroFinal: '4242', pagadorPadraoId: null },
            { id: 'card2', nome: 'Nubank adicional', bandeira: null, numeroFinal: null, pagadorPadraoId: null }
          ]
        }
      })
    );
    api.retomar.mockResolvedValue(importacao({ etapa: 'sugestoes' }));
    montar();
    await userEvent.upload(seletor(), pdf());
    expect(await screen.findByText('Mais de um cartão combina com este arquivo.')).toBeInTheDocument();
    expect(screen.getByText('Finais lidos no arquivo: 4242, 9911')).toBeInTheDocument();
    api.obterImportacao.mockResolvedValue(concluida());
    await userEvent.click(screen.getByRole('button', { name: /Nubank adicional/ }));
    expect(api.retomar).toHaveBeenCalledWith('imp1', { cartaoId: 'card2' });
    expect(api.enviar).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(onde()).toBe('/faturas/fat1/conciliar?sessao=sess1'));
  });

  it('sem cartão candidato explica o que fazer', async () => {
    api.enviar.mockResolvedValue(importacao({ status: 'aguardandoCartao', etapa: 'deteccao', ambiguidade: { motivo: 'semCartao', mensagem: '', finaisNoArquivo: ['1'], cartoes: [] } }));
    montar();
    await userEvent.upload(seletor(), pdf());
    expect(await screen.findByText('De qual cartão é esta fatura?')).toBeInTheDocument();
    expect(screen.getByText('Final lido no arquivo: 1')).toBeInTheDocument();
    expect(screen.getByText(/Nenhum cartão ativo encontrado/)).toBeInTheDocument();
  });

  it('PDF protegido: pede a senha só então, repete quando é inválida e segue quando abre', async () => {
    const aguardando = (codigo: string, mensagem: string) =>
      importacao({ status: 'aguardandoSenha', etapa: 'leitura', erro: { codigo, mensagem } });
    api.enviar.mockResolvedValue(aguardando('PDF_SENHA_OBRIGATORIA', 'Este PDF precisa de senha.'));
    montar();
    await userEvent.upload(seletor(), pdf());
    const campo = await screen.findByLabelText('Este PDF é protegido. Qual é a senha?');
    expect(screen.getByText(/primeiros dígitos do CPF/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Abrir PDF' })).toBeDisabled();

    api.retomar.mockResolvedValueOnce(aguardando('PDF_SENHA_INVALIDA', 'A senha informada não abre o PDF.'));
    await userEvent.type(campo, '000{Enter}');
    expect(api.retomar).toHaveBeenCalledWith('imp1', { senha: '000' });
    expect(await screen.findByRole('alert')).toHaveTextContent('A senha informada não abre o PDF. Tente de novo.');
    const novoCampo = screen.getByLabelText('Este PDF é protegido. Qual é a senha?');
    expect(novoCampo).toHaveValue('');
    expect(novoCampo).toHaveAttribute('aria-invalid', 'true');

    api.retomar.mockRejectedValueOnce(erroHttp(500, 'Servidor indisponível.'));
    await userEvent.type(novoCampo, '111{Enter}');
    await waitFor(() => expect(screen.getAllByRole('alert').length).toBeGreaterThan(1));

    api.retomar.mockResolvedValueOnce(importacao({ etapa: 'deteccao' }));
    api.obterImportacao.mockResolvedValue(concluida());
    await userEvent.clear(screen.getByLabelText('Este PDF é protegido. Qual é a senha?'));
    await userEvent.type(screen.getByLabelText('Este PDF é protegido. Qual é a senha?'), '123{Enter}');
    await waitFor(() => expect(onde()).toBe('/faturas/fat1/conciliar?sessao=sess1'));
    expect(api.enviar).toHaveBeenCalledTimes(1);
  });

  it('falha do processamento mostra a mensagem do servidor e permite enviar de novo', async () => {
    api.enviar.mockResolvedValueOnce(importacao());
    api.obterImportacao.mockResolvedValueOnce(importacao({ status: 'falhou', erro: { codigo: 'ARQUIVO_ILEGIVEL', mensagem: 'Não encontramos lançamentos neste arquivo.' } }));
    montar();
    await userEvent.upload(seletor(), pdf());
    expect(await screen.findByRole('alert')).toHaveTextContent('Não encontramos lançamentos neste arquivo.');
    api.enviar.mockResolvedValueOnce(concluida());
    await userEvent.click(screen.getByRole('button', { name: 'Enviar de novo' }));
    await waitFor(() => expect(onde()).toBe('/faturas/fat1/conciliar?sessao=sess1'));
    expect(api.enviar).toHaveBeenCalledTimes(2);
  });

  it('falha sem detalhe usa um texto padrão; falha do envio mostra o erro e pode ser removida', async () => {
    api.enviar.mockResolvedValueOnce(importacao({ status: 'falhou' }));
    montar();
    await userEvent.upload(seletor(), pdf());
    expect(await screen.findByRole('alert')).toHaveTextContent('Não foi possível processar este arquivo.');
    await userEvent.click(screen.getByRole('button', { name: 'Tirar nubank.pdf da lista' }));

    api.enviar.mockRejectedValueOnce(erroHttp(413, 'O PDF deve ter até 20 MB.'));
    await userEvent.upload(seletor(), pdf('grande.pdf'));
    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Enviar de novo' })).toBeInTheDocument();
  });

  it('falha passageira na consulta avisa e continua tentando', async () => {
    api.enviar.mockResolvedValue(importacao());
    api.obterImportacao.mockRejectedValueOnce(erroHttp(503, 'Fora do ar.')).mockResolvedValue(concluida());
    montar();
    await userEvent.upload(seletor(), pdf());
    await waitFor(() => expect(onde()).toBe('/faturas/fat1/conciliar?sessao=sess1'));
    expect(api.obterImportacao.mock.calls.length).toBeGreaterThanOrEqual(2);
  });
});

describe('cancelar um envio', () => {
  const cancelada = () =>
    importacao({ status: 'falhou', erro: { codigo: 'IMPORTACAO_CANCELADA', mensagem: 'Importação cancelada.' } } as Partial<ImportacaoFatura>);

  it('cancela um envio em processamento e mostra o estado cancelado, sem tom de erro', async () => {
    api.enviar.mockResolvedValue(importacao({ etapa: 'leitura' }));
    api.obterImportacao.mockReturnValue(new Promise(() => undefined));
    api.cancelarImportacao.mockResolvedValue(cancelada());
    montar();
    await userEvent.upload(seletor(), pdf());
    await userEvent.click(await screen.findByRole('button', { name: 'Cancelar o envio de nubank.pdf' }));
    expect(api.cancelarImportacao).toHaveBeenCalledWith('imp1');
    expect(await screen.findByText(/Envio cancelado/)).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.queryByRole('list', { name: 'Etapas do processamento' })).not.toBeInTheDocument();
    expect(screen.getByRole('listitem')).toHaveAttribute('data-status', 'cancelada');
    // O arquivo continua em memória: dá para enviar de novo ou tirar da lista.
    expect(screen.getByRole('button', { name: 'Enviar de novo' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Tirar nubank.pdf da lista' }));
    expect(screen.queryByRole('list', { name: 'Arquivos enviados' })).not.toBeInTheDocument();
  });

  it('também cancela quando o envio espera o cartão ou a senha', async () => {
    api.enviar.mockResolvedValue(importacao({ status: 'aguardandoSenha' }));
    api.cancelarImportacao.mockResolvedValue(cancelada());
    montar();
    await userEvent.upload(seletor(), pdf());
    await userEvent.click(await screen.findByRole('button', { name: 'Cancelar o envio de nubank.pdf' }));
    expect(await screen.findByText(/Envio cancelado/)).toBeInTheDocument();
    expect(screen.queryByLabelText(/Qual é a senha/)).not.toBeInTheDocument();
  });

  it('se o processamento terminou antes (422), segue para o estado real com a revisão pronta', async () => {
    api.enviar.mockResolvedValue(importacao({ etapa: 'sugestoes' }));
    let liberar: (v: ImportacaoFatura) => void = () => undefined;
    api.obterImportacao.mockReturnValueOnce(new Promise(() => undefined)).mockReturnValueOnce(new Promise((r) => (liberar = r)));
    api.cancelarImportacao.mockRejectedValue(erroHttp(422, 'O envio já terminou.'));
    montar();
    await userEvent.upload(seletor(), pdf());
    await userEvent.click(await screen.findByRole('button', { name: 'Cancelar o envio de nubank.pdf' }));
    await waitFor(() => expect(api.obterImportacao).toHaveBeenCalledTimes(2));
    await act(async () => liberar(concluida()));
    await waitFor(() => expect(onde()).toBe('/faturas/fat1/conciliar?sessao=sess1'));
  });

  it('envio que não existe mais (404) vira falha de envio; outra falha fica ao lado do arquivo', async () => {
    api.enviar.mockResolvedValue(importacao());
    api.obterImportacao.mockReturnValue(new Promise(() => undefined));
    api.cancelarImportacao.mockRejectedValueOnce(erroHttp(500, 'Servidor indisponível.')).mockRejectedValueOnce(erroHttp(404, 'Não encontrado.'));
    montar();
    await userEvent.upload(seletor(), pdf());
    await userEvent.click(await screen.findByRole('button', { name: 'Cancelar o envio de nubank.pdf' }));
    expect(await screen.findByText('Servidor indisponível.')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Cancelar o envio de nubank.pdf' }));
    expect(await screen.findByText(/Este envio não existe mais/)).toBeInTheDocument();
  });

  it('envio restaurado do navegador que já estava cancelado aparece como cancelado', async () => {
    window.localStorage.setItem(CHAVE, JSON.stringify([{ id: 'imp1', nomeArquivo: 'ontem.pdf' }]));
    api.obterImportacao.mockResolvedValue(cancelada());
    montar();
    expect(await screen.findByText(/Envio cancelado/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Cancelar o envio/ })).not.toBeInTheDocument();
  });
});

describe('retomada e compartilhamento', () => {
  it('volta a acompanhar envios guardados no navegador, sem navegar sozinho quando já estavam concluídos', async () => {
    window.localStorage.setItem(CHAVE, JSON.stringify([{ id: 'imp1', nomeArquivo: 'ontem.pdf' }, { id: 'imp2', nomeArquivo: 'sumiu.pdf' }, { id: 3 }]));
    api.obterImportacao.mockImplementation(async (id) => {
      if (id === 'imp2') throw erroHttp(404, 'Não encontrado');
      return concluida({ nomeArquivo: 'ontem.pdf' });
    });
    montar();
    expect(screen.getAllByText('Consultando o andamento…')).toHaveLength(2);
    expect(await screen.findByText('Pronto para revisar')).toBeInTheDocument();
    expect(await screen.findByText('Este envio não existe mais. Envie o arquivo de novo.')).toBeInTheDocument();
    expect(onde()).toBe('/faturas');
    expect(screen.queryByRole('button', { name: 'Enviar de novo' })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Tirar ontem.pdf da lista' }));
    await waitFor(() => expect(window.localStorage.getItem(CHAVE)).toBeNull());
  });

  it('ignora conteúdo corrompido guardado no navegador', () => {
    window.localStorage.setItem(CHAVE, '{quebrado');
    montar();
    expect(screen.queryByRole('list', { name: 'Arquivos enviados' })).not.toBeInTheDocument();
    window.localStorage.setItem(CHAVE, '{"a":1}');
  });

  it('recebe arquivos do "Compartilhar" do sistema', async () => {
    vi.mocked(lerArquivosCompartilhados).mockResolvedValue([pdf('do-banco.pdf')]);
    api.enviar.mockReturnValue(new Promise(() => undefined));
    const lidos = vi.fn();
    montar({ receberCompartilhados: true, onCompartilhadosLidos: lidos, focarAoAbrir: true });
    expect(await screen.findByText('do-banco.pdf')).toBeInTheDocument();
    expect(lidos).toHaveBeenCalled();
    expect(screen.getByRole('button', { name: /Importar fatura/ })).toHaveFocus();
  });

  it('avisa quando o compartilhamento chegou sem arquivo ou falhou', async () => {
    vi.mocked(lerArquivosCompartilhados).mockResolvedValueOnce([]);
    const { unmount } = montar({ receberCompartilhados: true });
    expect(await screen.findByRole('alert')).toHaveTextContent('Não encontramos o arquivo compartilhado. Escolha a fatura abaixo.');
    unmount();
    vi.mocked(lerArquivosCompartilhados).mockRejectedValueOnce(new Error('Cache bloqueado'));
    montar({ receberCompartilhados: true });
    expect(await screen.findByRole('alert')).toHaveTextContent(/Não foi possível abrir o arquivo compartilhado/);
  });
});
