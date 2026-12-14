import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { QueryClientProvider } from '@tanstack/react-query';
import { axe } from 'vitest-axe';
import * as matchers from 'vitest-axe/matchers';
import { RecorrenciaHorizonteCard } from './RecorrenciaHorizonteCard';
import { financeiroApi } from '../../services/http/financeiro-api';
import { createTestQueryClient } from '../../test/query-helpers';
import type { ConfiguracaoRecorrencia } from '../../types/financeiro';

vi.mock('../../services/http/financeiro-api', () => ({
  financeiroApi: { recorrencias: { obterConfiguracao: vi.fn(), salvarConfiguracao: vi.fn() } }
}));
vi.mock('../../store/notification-store', () => ({ notify: vi.fn() }));

expect.extend(matchers);

const config: ConfiguracaoRecorrencia = {
  mesesAFrente: 6,
  gerarTodas: false,
  mesesPadrao: 6,
  mesesMinimo: 1,
  mesesMaximo: 24,
  mesesTetoGerarTodas: 60,
  horizonteAte: '2027-06-30',
  limiteGeracaoManualAte: '2028-12-31',
  ocorrenciasGeradas: null
};

function renderCard(isAdmin: boolean) {
  const client = createTestQueryClient();
  const invalidate = vi.spyOn(client, 'invalidateQueries');
  const view = render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <RecorrenciaHorizonteCard isAdmin={isAdmin} />
      </MemoryRouter>
    </QueryClientProvider>
  );
  return { ...view, invalidate };
}

describe('RecorrenciaHorizonteCard', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(financeiroApi.recorrencias.obterConfiguracao).mockResolvedValue(config);
  });

  it('mostra a configuração atual, o horizonte e as regras', async () => {
    const { container } = renderCard(true);

    expect(await screen.findByRole('heading', { name: 'Quantas contas futuras a recorrência gera' })).toBeInTheDocument();
    expect(screen.getByText('Atual: 6 meses à frente')).toBeInTheDocument();
    expect(screen.getByText('30/06/2027')).toBeInTheDocument();
    expect(screen.getByLabelText('Meses à frente')).toHaveValue(6);
    expect(screen.getByText(/Diminuir não apaga nem cancela contas/)).toBeInTheDocument();
    expect(screen.getByText(/teto de 60 meses a partir de hoje/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Salvar horizonte' })).toBeDisabled();
    expect(await axe(container)).toHaveNoViolations();
  });

  it('aumentar: avisa que gera na hora, salva e informa quantas contas foram criadas', async () => {
    vi.mocked(financeiroApi.recorrencias.salvarConfiguracao).mockResolvedValue({ ...config, mesesAFrente: 12, ocorrenciasGeradas: 18 });
    vi.mocked(financeiroApi.recorrencias.obterConfiguracao).mockResolvedValueOnce(config).mockResolvedValue({ ...config, mesesAFrente: 12 });
    const { invalidate } = renderCard(true);
    const campo = await screen.findByLabelText('Meses à frente');

    await userEvent.clear(campo);
    await userEvent.type(campo, '12');
    expect(screen.getByText(/são criadas na hora/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Salvar horizonte' }));

    await waitFor(() => expect(financeiroApi.recorrencias.salvarConfiguracao).toHaveBeenCalledWith({ mesesAFrente: 12, gerarTodas: false }, expect.anything()));
    expect(await screen.findByRole('status')).toHaveTextContent('18 contas futuras foram criadas agora.');
    expect(screen.getByText('Atual: 12 meses à frente')).toBeInTheDocument();
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['contas-pagar'] });
  });

  it('diminuir: avisa que nada é apagado', async () => {
    vi.mocked(financeiroApi.recorrencias.salvarConfiguracao).mockResolvedValue({ ...config, mesesAFrente: 3, ocorrenciasGeradas: 0 });
    renderCard(true);
    const campo = await screen.findByLabelText('Meses à frente');

    await userEvent.clear(campo);
    await userEvent.type(campo, '3');
    expect(screen.getByText(/continuam lá/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Salvar horizonte' }));

    expect(await screen.findByRole('status')).toHaveTextContent('Nenhuma conta nova precisou ser criada.');
  });

  it('recusa valor fora da faixa sem chamar a API', async () => {
    renderCard(true);
    const campo = await screen.findByLabelText('Meses à frente');

    await userEvent.clear(campo);
    await userEvent.type(campo, '25');

    expect(screen.getByRole('alert')).toHaveTextContent('Informe um número inteiro de 1 a 24.');
    expect(screen.getByRole('button', { name: 'Salvar horizonte' })).toBeDisabled();
    await userEvent.click(screen.getByRole('button', { name: 'Desfazer alteração' }));
    expect(screen.getByLabelText('Meses à frente')).toHaveValue(6);
    expect(financeiroApi.recorrencias.salvarConfiguracao).not.toHaveBeenCalled();
  });

  it('"Gerar todas" envia gerarTodas e mantém o número guardado', async () => {
    vi.mocked(financeiroApi.recorrencias.salvarConfiguracao).mockResolvedValue({ ...config, gerarTodas: true, ocorrenciasGeradas: 1 });
    vi.mocked(financeiroApi.recorrencias.obterConfiguracao).mockResolvedValueOnce(config).mockResolvedValue({ ...config, gerarTodas: true });
    renderCard(true);

    await userEvent.click(await screen.findByRole('radio', { name: /Gerar todas/ }));
    expect(screen.getByLabelText('Meses à frente')).toBeDisabled();
    await userEvent.click(screen.getByRole('button', { name: 'Salvar horizonte' }));

    await waitFor(() => expect(financeiroApi.recorrencias.salvarConfiguracao).toHaveBeenCalledWith({ mesesAFrente: 6, gerarTodas: true }, expect.anything()));
    expect(await screen.findByText('Atual: Gerar todas (até 60 meses à frente)')).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('1 conta futura foi criada agora.');
  });

  it('mostra o erro do servidor ao salvar', async () => {
    vi.mocked(financeiroApi.recorrencias.salvarConfiguracao).mockRejectedValue(new Error('Apenas administradores podem alterar.'));
    renderCard(true);
    await userEvent.click(await screen.findByRole('radio', { name: /Gerar todas/ }));
    await userEvent.click(screen.getByRole('button', { name: 'Salvar horizonte' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Apenas administradores podem alterar.');
  });

  it('quem não administra vê a configuração e a explicação, sem controles', async () => {
    renderCard(false);

    expect(await screen.findByText('Atual: 6 meses à frente')).toBeInTheDocument();
    expect(screen.getByText(/Só quem administra o espaço pode mudar/)).toBeInTheDocument();
    expect(screen.getByText(/Diminuir não apaga nem cancela contas/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Salvar horizonte' })).not.toBeInTheDocument();
    expect(screen.queryByRole('radio')).not.toBeInTheDocument();
  });

  it('falha ao carregar: mostra o erro e permite tentar de novo', async () => {
    vi.mocked(financeiroApi.recorrencias.obterConfiguracao).mockRejectedValueOnce(new Error('Sem conexão.'));
    renderCard(true);

    expect(await screen.findByRole('alert')).toHaveTextContent('Sem conexão.');
    await userEvent.click(screen.getByRole('button', { name: 'Tentar novamente' }));
    expect(await screen.findByText('Atual: 6 meses à frente')).toBeInTheDocument();
  });
});
