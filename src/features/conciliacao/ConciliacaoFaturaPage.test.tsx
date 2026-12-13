import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { ConciliacaoFaturaPage } from './ConciliacaoFaturaPage';
import { conciliacaoFaturaApi } from '../../services/http/conciliacao-fatura-api';

vi.mock('../../services/http/conciliacao-fatura-api', () => ({ MAX_PDF_FATURA_MB: 20, MAX_PDF_FATURA_BYTES: 20 * 1024 * 1024, conciliacaoFaturaApi: {
  listar: vi.fn().mockResolvedValue([{ id: 's', nomeArquivo: 'fatura.pdf', status: 'EmRevisao' }]),
  obter: vi.fn().mockResolvedValue({ id: 's', faturaId: 'f', nomeArquivo: 'fatura.pdf', status: 'EmRevisao', avisoLeitura: 'Diferença de R$ 0,01. Revise.', totalDocumento: 99.99,
    itens: [{ id: 'i', data: '2026-09-01', descricaoOriginal: 'LOJA', valor: 100, numeroParcela: 1, quantidadeParcelas: 1,
      status: 'Pendente', contaPagarVinculadaId: null, valorAnteriorSistema: null, candidatos: [], atualizadoEmUtc: '2026-09-14T00:00:00Z' }], contasSistema: [] }),
  iniciar: vi.fn(), criar: vi.fn(), vincular: vi.fn(), sugerir: vi.fn(), salvarRascunho: vi.fn().mockResolvedValue({ atualizadoEmUtc: '2026-09-15T00:00:00Z' })
} }));
vi.mock('../../services/http/financeiro-api', () => ({ financeiroApi: { faturas: { obterPorId: vi.fn().mockResolvedValue({ dataVencimento: '2026-09-20', cartaoNome: 'Meu cartão' }) } } }));
vi.mock('../financeiro/module-config', () => {
  const config = { loadPessoaOptions: vi.fn().mockResolvedValue([{ value: 'p', label: 'Pessoa' }]),
    loadResponsavelOptions: vi.fn().mockResolvedValue([{ value: 'p', label: 'Pessoa' }]),
    loadFormaPagamentoOptions: vi.fn().mockResolvedValue([{ value: 'fp', label: 'Cartão', ehCartao: true }]),
    loadRateioOptions: vi.fn().mockResolvedValue([{ value: 'cg', label: 'Categoria' }]) };
  return { contasPagarModuleConfig: config, contasReceberModuleConfig: config };
});

it('retoma a revisão e salva a edição sem criar conta', async () => {
  render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <MemoryRouter initialEntries={['/faturas/f/conciliar']}><Routes><Route path="/faturas/:id/conciliar" element={<ConciliacaoFaturaPage />} /></Routes></MemoryRouter>
  </QueryClientProvider>);
  await userEvent.click(await screen.findByRole('button', { name: /Retomar fatura.pdf/ }));
  const descricao = await screen.findByRole('textbox', { name: 'Descrição de LOJA' });
  await userEvent.clear(descricao);
  await userEvent.type(descricao, 'Compra editada');
  await userEvent.click(screen.getByRole('button', { name: 'Salvar rascunho' }));
  expect(conciliacaoFaturaApi.criar).not.toHaveBeenCalled();
  expect(conciliacaoFaturaApi.salvarRascunho).toHaveBeenCalledWith('f', 's', 'i', expect.objectContaining({ descricao: 'Compra editada' }), '2026-09-14T00:00:00Z');
});

it('salva só os itens alterados e não repete o PUT sem nova alteração (PERF-06)', async () => {
  const item = (id: string, descricao: string) => ({ id, data: '2026-09-01', descricaoOriginal: descricao, valor: 10, numeroParcela: 1, quantidadeParcelas: 1,
    status: 'Pendente', contaPagarVinculadaId: null, valorAnteriorSistema: null, candidatos: [], atualizadoEmUtc: '2026-09-14T00:00:00Z' });
  vi.mocked(conciliacaoFaturaApi.obter).mockResolvedValueOnce({ id: 's', faturaId: 'f', nomeArquivo: 'fatura.pdf', status: 'EmRevisao', avisoLeitura: null, totalDocumento: null,
    itens: [item('a', 'LOJA A'), item('b', 'LOJA B'), item('c', 'LOJA C')], contasSistema: [] } as never);
  vi.mocked(conciliacaoFaturaApi.salvarRascunho).mockClear();
  render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <MemoryRouter initialEntries={['/faturas/f/conciliar']}><Routes><Route path="/faturas/:id/conciliar" element={<ConciliacaoFaturaPage />} /></Routes></MemoryRouter>
  </QueryClientProvider>);
  await userEvent.click(await screen.findByRole('button', { name: /Retomar fatura.pdf/ }));
  const descricao = await screen.findByRole('textbox', { name: 'Descrição de LOJA A' });
  await userEvent.clear(descricao);
  await userEvent.type(descricao, 'Só esta');
  await userEvent.click(screen.getByRole('button', { name: 'Salvar rascunho' }));
  expect(await screen.findByText('Rascunho salvo. Nenhuma conta foi criada.')).toBeInTheDocument();
  expect(conciliacaoFaturaApi.salvarRascunho).toHaveBeenCalledTimes(1);
  expect(conciliacaoFaturaApi.salvarRascunho).toHaveBeenCalledWith('f', 's', 'a', expect.objectContaining({ descricao: 'Só esta' }), '2026-09-14T00:00:00Z');

  await userEvent.click(screen.getByRole('button', { name: 'Salvar rascunho' }));
  expect(await screen.findByText('Nenhuma alteração para salvar.')).toBeInTheDocument();
  expect(conciliacaoFaturaApi.salvarRascunho).toHaveBeenCalledTimes(1);
});

it('oferece botão visível para anexar PDF sem duplicar o título do layout', async () => {
  vi.mocked(conciliacaoFaturaApi.iniciar).mockResolvedValue(await conciliacaoFaturaApi.obter('f', 's'));
  render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <MemoryRouter initialEntries={['/faturas/f/conciliar']}><Routes><Route path="/faturas/:id/conciliar" element={<ConciliacaoFaturaPage />} /></Routes></MemoryRouter>
  </QueryClientProvider>);
  const button = await screen.findByRole('button', { name: 'Anexar PDF da fatura' });
  expect(button).toBeVisible();
  expect(screen.queryByRole('heading', { name: 'Conciliar fatura' })).not.toBeInTheDocument();
  const input = screen.getByLabelText('PDF da fatura');
  const clicked = vi.spyOn(input, 'click');
  await userEvent.click(button);
  expect(clicked).toHaveBeenCalled();
  const file = new File(['pdf'], 'cartao.pdf', { type: 'application/pdf' });
  await userEvent.upload(input, file);
  expect(conciliacaoFaturaApi.iniciar).toHaveBeenCalledWith('f', file);
  expect(await screen.findByText('Arquivo anexado: fatura.pdf')).toBeVisible();
});

it('envia a senha, limpa após sucesso e mostra aviso persistido', async () => {
  vi.mocked(conciliacaoFaturaApi.iniciar).mockResolvedValue(await conciliacaoFaturaApi.obter('f', 's'));
  render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <MemoryRouter initialEntries={['/faturas/f/conciliar']}><Routes><Route path="/faturas/:id/conciliar" element={<ConciliacaoFaturaPage />} /></Routes></MemoryRouter>
  </QueryClientProvider>);
  const password = await screen.findByLabelText('Senha do PDF (se houver)');
  await userEvent.type(password, 'senha-teste');
  const file = new File(['pdf'], 'protegido.pdf', { type: 'application/pdf' });
  await userEvent.upload(screen.getByLabelText('PDF da fatura'), file);
  expect(conciliacaoFaturaApi.iniciar).toHaveBeenCalledWith('f', file, 'senha-teste');
  expect(await screen.findByText('Diferença de R$ 0,01. Revise.')).toBeVisible();
  expect(password).toHaveValue('');
  expect(screen.getByText(/Total impresso no PDF:/)).toHaveTextContent('99,99');
});

it('recusa no cliente PDF acima de 20 MB sem enviar (LMP-12; limite do backend, SEG-20)', async () => {
  vi.mocked(conciliacaoFaturaApi.iniciar).mockClear();
  render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <MemoryRouter initialEntries={['/faturas/f/conciliar']}><Routes><Route path="/faturas/:id/conciliar" element={<ConciliacaoFaturaPage />} /></Routes></MemoryRouter>
  </QueryClientProvider>);
  await screen.findByRole('button', { name: 'Anexar PDF da fatura' });
  const file = new File(['pdf'], 'grande.pdf', { type: 'application/pdf' });
  Object.defineProperty(file, 'size', { value: 21 * 1024 * 1024 });
  await userEvent.upload(screen.getByLabelText('PDF da fatura'), file);
  expect(conciliacaoFaturaApi.iniciar).not.toHaveBeenCalled();
  expect(await screen.findByRole('alert')).toHaveTextContent('O PDF passa de 20 MB. Envie um arquivo menor.');
  expect(screen.getByText(/PDF de até 20 MB e 20 páginas/)).toBeInTheDocument();
});

it('Sugerir com IA não sobrescreve o que foi editado e marca alterações não salvas (UX-W-20)', async () => {
  vi.mocked(conciliacaoFaturaApi.sugerir).mockResolvedValue({ sugestoes: [{ itemId: 'i', descricao: 'Sugestão IA', recebedorId: null, pagadorId: null, contaGerencialId: null, confianca: 0.8 }] } as never);
  render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <MemoryRouter initialEntries={['/faturas/f/conciliar']}><Routes><Route path="/faturas/:id/conciliar" element={<ConciliacaoFaturaPage />} /></Routes></MemoryRouter>
  </QueryClientProvider>);
  await userEvent.click(await screen.findByRole('button', { name: /Retomar fatura.pdf/ }));
  const descricao = await screen.findByRole('textbox', { name: 'Descrição de LOJA' });
  await userEvent.clear(descricao);
  await userEvent.type(descricao, 'Minha descrição');
  await userEvent.click(screen.getByRole('button', { name: 'Sugerir com IA' }));
  expect(await screen.findByText(/IA sugeriu campos para 1 item \(só nos campos vazios\)/)).toBeInTheDocument();
  expect(descricao).toHaveValue('Minha descrição');
});
