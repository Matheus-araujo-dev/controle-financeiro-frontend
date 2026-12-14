import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { QuickAddModal } from '../features/cadastros/quick-add/QuickAddModal';
import { ConfirmDialog } from '../components/feedback/ConfirmDialog';
import { ChoiceDialog } from '../components/feedback/ChoiceDialog';
import { QuickLaunchModal } from '../components/quick-launch/QuickLaunchButton';
import { hasOpenModal } from './modal-stack';

vi.mock('../services/http/cadastros-api', () => {
  const page = { items: [], page: 1, pageSize: 200, totalItems: 0, totalPages: 1 };
  const listar = () => Promise.resolve(page);
  return {
    cadastrosApi: {
      pessoas: { listar }, formasPagamento: { listar }, cartoes: { listar }, contasGerenciais: { listar }, contasBancarias: { listar }
    }
  };
});

describe('pilha de modais (R2-FE-12)', () => {
  it('Esc fecha só o modal de cima', async () => {
    const onCloseBaixo = vi.fn();
    const onCloseCima = vi.fn();
    render(
      <>
        <QuickAddModal open title="De baixo" onClose={onCloseBaixo} onSubmit={vi.fn()}>campos</QuickAddModal>
        <ConfirmDialog open title="De cima" body="?" onClose={onCloseCima} onConfirm={vi.fn()} />
      </>
    );
    await userEvent.keyboard('{Escape}');
    expect(onCloseCima).toHaveBeenCalledTimes(1);
    expect(onCloseBaixo).not.toHaveBeenCalled();
  });

  it('ChoiceDialog por cima de ConfirmDialog: Esc é só dele', async () => {
    const onCloseBaixo = vi.fn();
    const onCloseCima = vi.fn();
    render(
      <>
        <ConfirmDialog open title="De baixo" body="?" onClose={onCloseBaixo} onConfirm={vi.fn()} />
        <ChoiceDialog open title="De cima" onClose={onCloseCima} />
      </>
    );
    await userEvent.keyboard('{Escape}');
    expect(onCloseCima).toHaveBeenCalledTimes(1);
    expect(onCloseBaixo).not.toHaveBeenCalled();
  });

  it('cadastro rápido sobre o lançamento rápido: Esc não fecha nem pede para descartar o lançamento', async () => {
    const onCloseLancamento = vi.fn();
    const onCloseCadastro = vi.fn();
    render(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <QuickLaunchModal onClose={onCloseLancamento} />
        <QuickAddModal open title="Nova pessoa" onClose={onCloseCadastro} onSubmit={vi.fn()}>campos</QuickAddModal>
      </QueryClientProvider>
    );
    await screen.findByRole('dialog', { name: 'Nova pessoa' });
    await userEvent.keyboard('{Escape}');
    expect(onCloseCadastro).toHaveBeenCalledTimes(1);
    expect(onCloseLancamento).not.toHaveBeenCalled();
    expect(screen.queryByText(/Descartar dados/)).not.toBeInTheDocument();
  });

  it('a pilha esvazia quando os modais fecham', () => {
    const { rerender, unmount } = render(<ConfirmDialog open title="A" body="?" onClose={vi.fn()} onConfirm={vi.fn()} />);
    expect(hasOpenModal()).toBe(true);
    rerender(<ConfirmDialog open={false} title="A" body="?" onClose={vi.fn()} onConfirm={vi.fn()} />);
    expect(hasOpenModal()).toBe(false);
    unmount();
  });
});

describe('QuickAddModal: envio por teclado (R2-FE-11)', () => {
  it('Enter num campo e Ctrl+Enter enviam o cadastro', async () => {
    const onSubmit = vi.fn();
    render(
      <QuickAddModal open title="Nova pessoa" onClose={vi.fn()} onSubmit={onSubmit}>
        <input aria-label="Nome" />
      </QuickAddModal>
    );
    await userEvent.type(screen.getByLabelText('Nome'), 'Ana{Enter}');
    expect(onSubmit).toHaveBeenCalledTimes(1);
    await userEvent.keyboard('{Control>}{Enter}{/Control}');
    expect(onSubmit).toHaveBeenCalledTimes(2);
  });

  it('não envia com o envio desabilitado', async () => {
    const onSubmit = vi.fn();
    render(
      <QuickAddModal open title="Nova pessoa" onClose={vi.fn()} onSubmit={onSubmit} submitDisabled>
        <input aria-label="Nome" />
      </QuickAddModal>
    );
    await userEvent.type(screen.getByLabelText('Nome'), 'Ana{Enter}');
    await userEvent.keyboard('{Control>}{Enter}{/Control}');
    expect(onSubmit).not.toHaveBeenCalled();
  });
});
