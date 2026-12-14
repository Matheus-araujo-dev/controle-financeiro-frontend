import { limparDadosLocaisDoApp } from './local-data-cleanup';

const cancelarPush = vi.hoisted(() => vi.fn().mockResolvedValue(true));
vi.mock('./push-cleanup', () => ({ cancelarPushDoAparelho: cancelarPush }));

describe('limparDadosLocaisDoApp', () => {
  afterEach(() => {
    localStorage.clear();
    sessionStorage.clear();
  });

  it('apaga sessão, rascunhos e preferências do usuário, cancela o push e mantém só o tema', async () => {
    localStorage.setItem('controle-financeiro-auth', '{"state":{}}');
    localStorage.setItem('saved-views:u1:w1:contas-pagar', '[]');
    localStorage.setItem('quick-launch:u1:w1:pagar', '{}');
    localStorage.setItem('theme-preference', 'dark');
    sessionStorage.setItem('filters:u1:w1:contas-pagar', '{}');

    await limparDadosLocaisDoApp();

    expect(cancelarPush).toHaveBeenCalledTimes(1);
    expect(Object.keys(localStorage)).toEqual(['theme-preference']);
    expect(sessionStorage.length).toBe(0);
  });
});
