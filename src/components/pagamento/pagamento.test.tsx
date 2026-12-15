import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClientProvider } from '@tanstack/react-query';
import { useState } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createTestQueryClient } from '../../test/query-helpers';

const notify = vi.fn();
vi.mock('../../store/notification-store', () => ({ notify: (...args: unknown[]) => notify(...args) }));

const api = vi.hoisted(() => ({ extrair: vi.fn(), obterDaRecorrencia: vi.fn(), salvarNaRecorrencia: vi.fn() }));
vi.mock('../../services/http/codigos-pagamento-api', () => ({ codigosPagamentoApi: api }));
vi.mock('../../shared/ler-qr-codes', () => ({
  lerQrCodes: vi.fn(async () => []),
  ehPdf: (f: File) => f.name.endsWith('.pdf'),
  ehImagem: (f: File) => f.type.startsWith('image/')
}));

import { CopiarCodigoButton } from './CopiarCodigoButton';
import { PagamentoBloco } from './PagamentoBloco';
import { CodigoPagamentoField } from './CodigoPagamentoField';
import { RecorrenciaCodigosPagamentoCard } from '../../features/financeiro/RecorrenciaCodigosPagamentoCard';

const BOLETO = '00190500954014481606906809350314337370000000100';

function Campo({ inicial = '' }: { inicial?: string }) {
  const [valor, setValor] = useState(inicial);
  return <CodigoPagamentoField value={valor} onChange={setValor} referencia={{ valor: 1, vencimento: null }} />;
}

beforeEach(() => {
  notify.mockReset();
  Object.values(api).forEach((fn) => fn.mockReset());
});

describe('CopiarCodigoButton', () => {
  it('copia e mostra "Copiado"', async () => {
    const writeText = vi.fn(async () => undefined);
    Object.assign(navigator, { clipboard: { writeText } });
    render(<CopiarCodigoButton codigo="abc" />);
    fireEvent.click(screen.getByRole('button'));
    await waitFor(() => expect(notify).toHaveBeenCalledWith('success', 'Copiado', expect.any(String)));
    expect(writeText).toHaveBeenCalledWith('abc');
  });

  it('mostra erro quando a cópia falha', async () => {
    Object.assign(navigator, { clipboard: { writeText: vi.fn(async () => { throw new Error('x'); }) } });
    render(<CopiarCodigoButton codigo="abc" compact />);
    fireEvent.click(screen.getByRole('button', { name: 'Copiar código de pagamento' }));
    await waitFor(() => expect(notify).toHaveBeenCalledWith('error', expect.any(String), expect.any(String)));
  });
});

describe('PagamentoBloco', () => {
  it('mostra o código efetivo e a origem', () => {
    render(<PagamentoBloco pagamento={{ codigoEfetivo: 'a@b.com', tipoEfetivo: 'CHAVE_PIX', origemEfetivo: 'PESSOA' }} />);
    expect(screen.getByTestId('codigo-pagamento-efetivo')).toHaveTextContent('a@b.com');
    expect(screen.getByText(/chave Pix padrão do recebedor/)).toBeInTheDocument();
  });

  it('explica quando não há código', () => {
    render(<PagamentoBloco pagamento={null} />);
    expect(screen.getByText(/Sem código de pagamento/)).toBeInTheDocument();
  });
});

describe('CodigoPagamentoField', () => {
  it('detecta o tipo ao colar e mostra erro de código inválido', () => {
    render(<Campo />);
    const input = screen.getByLabelText(/Código de pagamento/);
    fireEvent.change(input, { target: { value: BOLETO } });
    expect(screen.getByText('Boleto detectado.')).toBeInTheDocument();
    fireEvent.change(input, { target: { value: 'xyz' } });
    expect(screen.getByRole('alert')).toHaveTextContent(/não reconhecido/);
  });

  it('lê o código de um PDF e usa o candidato escolhido', async () => {
    api.extrair.mockResolvedValue({ candidatos: [{ codigo: BOLETO, tipo: 'BOLETO_BANCARIO', tipoDescricao: 'Boleto', valor: 1 }], avisos: [] });
    render(<Campo />);
    const arquivo = new File(['%PDF'], 'boleto.pdf', { type: 'application/pdf' });
    fireEvent.change(screen.getByTestId('codigo-pagamento-arquivo'), { target: { files: [arquivo] } });
    await waitFor(() => expect(api.extrair).toHaveBeenCalled());
    fireEvent.click(await screen.findByRole('button', { name: 'Usar código' }));
    await waitFor(() => expect(screen.getByLabelText(/Código de pagamento/)).toHaveValue(BOLETO));
  });

  it('mostra o erro de arquivo inválido na tela', async () => {
    render(<Campo />);
    const arquivo = new File(['x'], 'nota.txt', { type: 'text/plain' });
    fireEvent.change(screen.getByTestId('codigo-pagamento-arquivo'), { target: { files: [arquivo] } });
    expect(await screen.findByText(/Envie um PDF ou uma imagem/)).toBeInTheDocument();
  });
});

describe('RecorrenciaCodigosPagamentoCard', () => {
  function renderCard() {
    return render(
      <QueryClientProvider client={createTestQueryClient()}>
        <RecorrenciaCodigosPagamentoCard recorrenciaId="r1" />
      </QueryClientProvider>
    );
  }

  it('edita o código da competência e salva', async () => {
    api.obterDaRecorrencia.mockResolvedValue({ recorrenciaId: 'r1', ocorrenciasAtualizadas: 0, itens: [{ competencia: '2026-01', dataVencimento: '2026-01-10', valor: 1, codigo: null }] });
    api.salvarNaRecorrencia.mockResolvedValue({ recorrenciaId: 'r1', ocorrenciasAtualizadas: 1, itens: [{ competencia: '2026-01', codigo: BOLETO }] });
    renderCard();
    const input = await screen.findByLabelText('Código de pagamento de 01/2026');
    fireEvent.change(input, { target: { value: BOLETO } });
    fireEvent.click(screen.getByRole('button', { name: 'Salvar códigos' }));
    await waitFor(() => expect(api.salvarNaRecorrencia).toHaveBeenCalledWith('r1', [{ competencia: '2026-01', codigo: BOLETO }]));
    expect(notify).toHaveBeenCalledWith('success', 'Códigos salvos', expect.stringContaining('1 conta'));
  });

  it('mostra o erro do servidor na tela', async () => {
    api.obterDaRecorrencia.mockResolvedValue({ recorrenciaId: 'r1', ocorrenciasAtualizadas: 0, itens: [{ competencia: '2026-01', codigo: null }] });
    api.salvarNaRecorrencia.mockRejectedValue(new Error('Falhou geral'));
    renderCard();
    fireEvent.change(await screen.findByLabelText('Código de pagamento de 01/2026'), { target: { value: BOLETO } });
    fireEvent.click(screen.getByRole('button', { name: 'Salvar códigos' }));
    expect(await screen.findAllByRole('alert')).not.toHaveLength(0);
  });

  it('bloqueia código inválido e importa do PDF na competência sugerida', async () => {
    api.obterDaRecorrencia.mockResolvedValue({ recorrenciaId: 'r1', ocorrenciasAtualizadas: 0, itens: [{ competencia: '2026-01', dataVencimento: '2026-01-10', valor: 1, codigo: null }] });
    api.extrair.mockResolvedValue({ candidatos: [{ codigo: BOLETO, tipoDescricao: 'Boleto', valor: 1, vencimento: '2026-03-05' }], avisos: [] });
    renderCard();
    const input = await screen.findByLabelText('Código de pagamento de 01/2026');
    fireEvent.change(input, { target: { value: 'xyz' } });
    fireEvent.click(screen.getByRole('button', { name: 'Salvar códigos' }));
    expect(await screen.findByText(/Código inválido em 01\/2026/)).toBeInTheDocument();
    expect(api.salvarNaRecorrencia).not.toHaveBeenCalled();

    fireEvent.change(screen.getByTestId('recorrencia-codigos-arquivo'), { target: { files: [new File(['%PDF'], 'a.pdf', { type: 'application/pdf' })] } });
    fireEvent.click(await screen.findByRole('button', { name: 'Aplicar na tabela' }));
    expect(await screen.findByLabelText('Código de pagamento de 03/2026')).toHaveValue(BOLETO);
  });

  it('adiciona competência', async () => {
    api.obterDaRecorrencia.mockResolvedValue({ recorrenciaId: 'r1', ocorrenciasAtualizadas: 0, itens: [] });
    renderCard();
    await screen.findByText(/Nenhuma competência/);
    fireEvent.change(screen.getByLabelText('Nova competência'), { target: { value: '2027-02' } });
    fireEvent.click(screen.getByRole('button', { name: 'Adicionar' }));
    expect(screen.getByLabelText('Código de pagamento de 02/2027')).toBeInTheDocument();
  });
});
