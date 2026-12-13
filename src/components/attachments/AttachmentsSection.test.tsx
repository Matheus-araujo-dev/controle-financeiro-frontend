import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AttachmentsSection } from './AttachmentsSection';
import { anexosApi } from '../../services/http/anexos-api';

vi.mock('../../services/http/anexos-api', () => ({
  anexosApi: { listar: vi.fn(), enviar: vi.fn(), excluir: vi.fn(), baixar: vi.fn() },
}));

const anexo = { id: 'a1', nomeArquivo: 'nota.pdf', mimeType: 'application/pdf', tamanhoBytes: 2048, criadoEmUtc: '2026-12-01T12:00:00Z', origem: 'Manual' };

function renderIt() {
  return render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <AttachmentsSection tipoEntidade={'ContaPagar' as never} entidadeId="cp-1" />
    </QueryClientProvider>
  );
}

describe('AttachmentsSection (UX-W-31)', () => {
  beforeEach(() => vi.clearAllMocks());

  it('confirma a exclusão no ConfirmDialog e mostra "excluindo" até a API responder', async () => {
    vi.mocked(anexosApi.listar).mockResolvedValue([anexo] as never);
    let resolver: () => void = () => {};
    vi.mocked(anexosApi.excluir).mockReturnValue(new Promise<void>((r) => { resolver = r; }) as never);
    renderIt();
    await userEvent.click(await screen.findByRole('button', { name: 'Excluir nota.pdf' }));
    const dialog = screen.getByRole('dialog', { name: 'Excluir anexo' });
    await userEvent.click(screen.getByRole('button', { name: 'Excluir' }));
    expect(anexosApi.excluir).toHaveBeenCalledWith('ContaPagar', 'cp-1', 'a1');
    expect(dialog).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Excluir$/ })).toHaveAttribute('disabled');
    resolver();
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('não expõe a mensagem técnica do erro de carregamento', async () => {
    vi.mocked(anexosApi.listar).mockRejectedValue(new Error('Request failed with status code 500'));
    renderIt();
    expect(await screen.findByText('Não foi possível carregar os anexos.')).toBeInTheDocument();
    expect(screen.queryByText(/status code/)).not.toBeInTheDocument();
  });

  it('campo de arquivo acessível que aceita fotos da câmera', async () => {
    vi.mocked(anexosApi.listar).mockResolvedValue([] as never);
    renderIt();
    const input = await screen.findByLabelText(/Anexar arquivo/);
    expect(input).toHaveAttribute('type', 'file');
    expect(input.getAttribute('accept')).toContain('image/*');
    expect(await screen.findByText('Nenhum anexo ainda.')).toBeInTheDocument();
  });
});
