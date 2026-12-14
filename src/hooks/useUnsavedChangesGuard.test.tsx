import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { createMemoryRouter, Link, MemoryRouter, RouterProvider } from 'react-router-dom';
import { useUnsavedChangesGuard } from './useUnsavedChangesGuard';

function Formulario() {
  const [valor, setValor] = useState('');
  const guard = useUnsavedChangesGuard(valor !== '');
  return (
    <div>
      {guard.dialog}
      <Link to="/outra">Ir para outra tela</Link>
      <Link to="/form?aba=2">Trocar aba</Link>
      <form {...guard.formProps}>
        <input aria-label="Descrição" value={valor} onChange={(event) => setValor(event.target.value)} />
        <button type="button" onClick={() => guard.navigate('/outra')}>Salvar</button>
      </form>
      <button type="button" onClick={() => setValor('carga automática')}>Simular carga</button>
    </div>
  );
}

function renderForm() {
  const router = createMemoryRouter(
    [
      { path: '/form', element: <Formulario /> },
      { path: '/outra', element: <p>Outra tela</p> }
    ],
    { initialEntries: ['/form'] }
  );
  render(<RouterProvider router={router} />);
  return router;
}

describe('useUnsavedChangesGuard (R2-FE-10)', () => {
  it('pergunta antes de sair com dados digitados; "Continuar editando" mantém a tela', async () => {
    const router = renderForm();
    await userEvent.type(screen.getByLabelText('Descrição'), 'Aluguel');
    await userEvent.click(screen.getByRole('link', { name: 'Ir para outra tela' }));
    expect(await screen.findByRole('dialog', { name: 'Sair sem salvar?' })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/form');

    await userEvent.click(screen.getByRole('button', { name: 'Continuar editando' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(screen.getByLabelText('Descrição')).toHaveValue('Aluguel');

    await userEvent.click(screen.getByRole('link', { name: 'Ir para outra tela' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Sair sem salvar' }));
    expect(await screen.findByText('Outra tela')).toBeInTheDocument();
  });

  it('não pergunta quando o próprio formulário navega (salvar/cancelar)', async () => {
    renderForm();
    await userEvent.type(screen.getByLabelText('Descrição'), 'Aluguel');
    await userEvent.click(screen.getByRole('button', { name: 'Salvar' }));
    expect(await screen.findByText('Outra tela')).toBeInTheDocument();
  });

  it('não pergunta sem interação do usuário no formulário nem ao mudar só a query string', async () => {
    const router = renderForm();
    await userEvent.click(screen.getByRole('button', { name: 'Simular carga' }));
    await userEvent.click(screen.getByRole('link', { name: 'Trocar aba' }));
    expect(router.state.location.search).toBe('?aba=2');
    await userEvent.click(screen.getByRole('link', { name: 'Ir para outra tela' }));
    expect(await screen.findByText('Outra tela')).toBeInTheDocument();
  });

  it('aciona o aviso do navegador ao fechar a aba só com alterações', async () => {
    renderForm();
    const limpo = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(limpo);
    expect(limpo.defaultPrevented).toBe(false);
    await userEvent.type(screen.getByLabelText('Descrição'), 'x');
    const sujo = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(sujo);
    expect(sujo.defaultPrevented).toBe(true);
  });

  it('fora de um data router (testes de unidade) não quebra e não renderiza diálogo', async () => {
    render(<MemoryRouter initialEntries={['/form']}><Formulario /></MemoryRouter>);
    await userEvent.type(screen.getByLabelText('Descrição'), 'x');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});
