import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import userEvent from '@testing-library/user-event';
import { AuditoriaPage } from './AuditoriaPage';
import { rotaDaEntidade, iconeOrigem } from './rotas-entidade';

vi.mock('../../services/http/auditoria-api', () => ({
  auditoriaApi: { historico: vi.fn(), listar: vi.fn(), opcoes: vi.fn() }
}));

import { auditoriaApi } from '../../services/http/auditoria-api';

const opcoes = {
  tiposEntidade: [{ codigo: 'pessoas', rotulo: 'Pessoa' }],
  origens: [{ codigo: 'Mcp', rotulo: 'MCP' }, { codigo: 'Tela', rotulo: 'Tela' }],
  acoes: [{ codigo: 'criacao', rotulo: 'Criação' }],
  autores: [{ id: 'u1', nome: 'Ana', tipo: 'Membro' }]
};

function item(over: Record<string, unknown> = {}) {
  return {
    id: 'a1',
    tipoEntidade: 'pessoas',
    tipoEntidadeRotulo: 'Pessoa',
    entidadeId: 'p1',
    entidadeDescricao: 'Mercado Bom',
    entidadeExcluida: false,
    acao: 'Edição',
    realizadoPor: 'Ana',
    origem: 'Mcp',
    origemRotulo: 'MCP',
    ocorreuEmUtc: '2026-07-01T10:00:00Z',
    alteracoes: [
      { campo: 'Categoria de despesa padrão', antes: null, depois: 'Alimentação' },
      { campo: 'Ativo', antes: 'Sim', depois: 'Não' },
      { campo: 'Telefone', antes: 'a', depois: 'b' }
    ],
    regraRecorrenciaId: null,
    ...over
  };
}

function renderPage() {
  return render(
    <MemoryRouter initialEntries={['/auditoria']}>
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } })}>
        <Routes>
          <Route path="/auditoria" element={<AuditoriaPage />} />
          <Route path="/pessoas/:id" element={<div>Tela da pessoa</div>} />
        </Routes>
      </QueryClientProvider>
    </MemoryRouter>
  );
}

describe('AuditoriaPage', () => {
  beforeEach(() => {
    vi.mocked(auditoriaApi.opcoes).mockResolvedValue(opcoes);
    vi.mocked(auditoriaApi.listar).mockReset();
  });

  it('lista entradas com nome, autor, origem e resumo "campo: antes → depois"; linha leva à entidade', async () => {
    vi.mocked(auditoriaApi.listar).mockResolvedValue({ items: [item()], page: 1, pageSize: 25, totalItems: 1, totalPages: 1 });
    renderPage();

    expect(await screen.findByText('Mercado Bom')).toBeInTheDocument();
    expect(screen.getByText('por Ana')).toBeInTheDocument();
    expect(screen.getByText('MCP')).toBeInTheDocument();
    expect(screen.getByText(/Categoria de despesa padrão: — → Alimentação · Ativo: Sim → Não · \+1/)).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: /Categoria de despesa padrão/ }));
    expect(screen.getByText('Campos alterados')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Mercado Bom' }));
    expect(await screen.findByText('Tela da pessoa')).toBeInTheDocument();
  });

  it('filtro de origem refaz a consulta na página 1; paginação avança', async () => {
    vi.mocked(auditoriaApi.listar).mockResolvedValue({ items: [item()], page: 1, pageSize: 25, totalItems: 60, totalPages: 3 });
    renderPage();
    await screen.findByText('Mercado Bom');

    await userEvent.click(screen.getByRole('button', { name: 'Próxima' }));
    await waitFor(() => expect(auditoriaApi.listar).toHaveBeenLastCalledWith(expect.objectContaining({ page: 2 })));

    await userEvent.click(screen.getByRole('button', { name: 'Origem' }));
    await userEvent.click(await screen.findByText('Tela'));
    await waitFor(() => expect(auditoriaApi.listar).toHaveBeenLastCalledWith(expect.objectContaining({ origem: 'Tela', page: 1 })));

    await userEvent.click(screen.getByRole('button', { name: 'Limpar filtros' }));
    await waitFor(() => expect(auditoriaApi.listar).toHaveBeenLastCalledWith(expect.objectContaining({ origem: '' })));
  });

  it('entidade excluída não é link; lista vazia mostra estado vazio', async () => {
    vi.mocked(auditoriaApi.listar).mockResolvedValueOnce({ items: [item({ entidadeExcluida: true, acao: 'Exclusão', alteracoes: [] })], page: 1, pageSize: 25, totalItems: 1, totalPages: 1 });
    const { unmount } = renderPage();
    expect(await screen.findByText('(excluído)')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Mercado Bom' })).toBeNull();
    unmount();

    vi.mocked(auditoriaApi.listar).mockResolvedValueOnce({ items: [], page: 1, pageSize: 25, totalItems: 0, totalPages: 0 });
    renderPage();
    expect(await screen.findByText('Nenhuma alteração encontrada')).toBeInTheDocument();
  });

  it('erro mostra estado de erro', async () => {
    vi.mocked(auditoriaApi.listar).mockRejectedValue(new Error('falhou'));
    renderPage();
    expect(await screen.findByText('Não foi possível carregar a auditoria')).toBeInTheDocument();
  });
});

describe('rotas-entidade', () => {
  it('mapeia tipo para a tela de detalhe', () => {
    expect(rotaDaEntidade('cartoes', 'x')).toBe('/cartoes/x');
    expect(rotaDaEntidade('transferencias', 'x')).toBe('/movimentacoes');
    expect(rotaDaEntidade('outra', 'x')).toBeNull();
  });

  it('ícone por origem', () => {
    expect(iconeOrigem('Mcp')).toBe('link');
    expect(iconeOrigem('Recorrencia')).toBe('autorenew');
    expect(iconeOrigem(null)).toBe('tune');
    for (const o of ['Tela', 'Assistente', 'Integracao', 'ImportacaoFatura', 'ImportacaoWhatsapp']) {
      expect(iconeOrigem(o)).not.toBe('tune');
    }
  });
});

describe('AuditoriaPage no celular', () => {
  const original = window.matchMedia;
  beforeEach(() => {
    Object.defineProperty(window, 'matchMedia', { configurable: true, writable: true, value: vi.fn().mockReturnValue({ matches: true, addEventListener: vi.fn(), removeEventListener: vi.fn() }) });
    vi.mocked(auditoriaApi.opcoes).mockResolvedValue(opcoes);
  });
  afterEach(() => Object.defineProperty(window, 'matchMedia', { configurable: true, writable: true, value: original }));

  it('agrupa por dia com cabeçalho fixo e cards compactos', async () => {
    vi.mocked(auditoriaApi.listar).mockResolvedValue({
      items: [item(), item({ id: 'a2', ocorreuEmUtc: '2026-06-30T15:00:00Z', entidadeDescricao: 'Padaria' })],
      page: 1, pageSize: 25, totalItems: 2, totalPages: 1
    });
    renderPage();
    const dias = await screen.findAllByTestId('auditoria-dia');
    expect(dias).toHaveLength(2);
    expect(dias[0]).toHaveAccessibleName(/^QUA, 01 JUL/);
    expect(screen.getAllByTestId('auditoria-card')[0]).toHaveTextContent('Pessoa · por Ana');
  });
});
