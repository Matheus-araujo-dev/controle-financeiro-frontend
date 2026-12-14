import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { NovaConciliacaoModal } from './NovaConciliacaoModal';
import { conciliacoesApi } from '../../services/http/conciliacoes-api';
import { AxiosError, AxiosHeaders } from 'axios';
import { notify } from '../../store/notification-store';

vi.mock('../../services/http/conciliacoes-api', () => ({ conciliacoesApi: { criar: vi.fn() } }));
vi.mock('../../store/notification-store', () => ({ notify: vi.fn() }));
vi.mock('../../services/http/cadastros-api', () => ({
  cadastrosApi: {
    contasBancarias: {
      listar: vi.fn().mockResolvedValue({
        items: [{ id: 'b1', nome: 'Conta principal', banco: 'Banco Exemplo' }], page: 1, pageSize: 200, totalItems: 1, totalPages: 1
      })
    }
  }
}));

async function importar(linhasIgnoradas: number) {
  vi.mocked(conciliacoesApi.criar).mockResolvedValue({ id: 'c1', linhasIgnoradas } as never);
  const onSuccess = await enviar();
  await waitFor(() => expect(onSuccess).toHaveBeenCalled());
}

async function enviar() {
  const onSuccess = vi.fn();
  const { container } = render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <NovaConciliacaoModal open onClose={vi.fn()} onSuccess={onSuccess} />
    </QueryClientProvider>
  );
  await userEvent.click(await screen.findByRole('combobox', { name: 'Conta bancária' }));
  await userEvent.click(await screen.findByRole('option', { name: 'Conta principal — Banco Exemplo' }));
  const input = container.ownerDocument.querySelector('input[type="file"]') as HTMLInputElement;
  fireEvent.change(input, { target: { files: [new File(['data;valor'], 'extrato.csv', { type: 'text/csv' })] } });
  await userEvent.click(await screen.findByRole('button', { name: 'Importar extrato' }));
  return onSuccess;
}

describe('NovaConciliacaoModal', () => {
  beforeEach(() => vi.clearAllMocks());

  it('avisa quantas linhas do arquivo foram ignoradas na importação (LOG-09)', async () => {
    await importar(3);
    expect(conciliacoesApi.criar).toHaveBeenCalledWith('b1', expect.any(File));
    expect(notify).toHaveBeenCalledWith('warning', 'Extrato importado com 3 linhas ignoradas',
      expect.stringMatching(/sem data ou valor legível/));
  });

  it('sem linhas ignoradas, só confirma a importação', async () => {
    await importar(0);
    expect(notify).toHaveBeenCalledWith('success', 'Conciliação criada');
  });

  it('extrato grande demais (400) mostra a mensagem do servidor e não fecha o modal', async () => {
    const message = 'O extrato tem mais de 5.000 linhas. Divida o arquivo em períodos menores.';
    vi.mocked(conciliacoesApi.criar).mockRejectedValue(
      new AxiosError('Request failed with status code 400', 'ERR_BAD_REQUEST', undefined, undefined, {
        status: 400, data: { message }, statusText: '', headers: {}, config: { headers: new AxiosHeaders() }
      })
    );
    const onSuccess = await enviar();
    expect(await screen.findByText(message)).toBeInTheDocument();
    expect(onSuccess).not.toHaveBeenCalled();
    expect(screen.getByText(/Até 5.000 lançamentos por arquivo/)).toBeInTheDocument();
  });
});
