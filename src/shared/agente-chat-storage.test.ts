import { agenteChatStorageKeys, clearAgenteChatStorage } from './agente-chat-storage';

describe('agente-chat-storage', () => {
  afterEach(() => window.localStorage.clear());

  it('gera chaves diferentes por usuário e por espaço', () => {
    const a = agenteChatStorageKeys({ userId: 'u1', workspace: { id: 'w1' } })!;
    const outroUsuario = agenteChatStorageKeys({ userId: 'u2', workspace: { id: 'w1' } })!;
    const outroEspaco = agenteChatStorageKeys({ userId: 'u1', workspace: { id: 'w2' } })!;

    expect(a.mensagens).toBe('agente-chat:u1:w1:mensagens');
    expect(a.conversaId).toBe('agente-chat:u1:w1:conversaId');
    expect(outroUsuario.mensagens).not.toBe(a.mensagens);
    expect(outroEspaco.mensagens).not.toBe(a.mensagens);
  });

  it('usa a família quando não há workspace e não gera chave sem usuário', () => {
    expect(agenteChatStorageKeys({ userId: 'u1', familia: { id: 'f1' } })?.mensagens)
      .toBe('agente-chat:u1:f1:mensagens');
    expect(agenteChatStorageKeys(null)).toBeNull();
  });

  it('apaga o histórico de todos os usuários e as chaves antigas sem escopo, preservando o resto', () => {
    window.localStorage.setItem('agente-chat:u1:w1:mensagens', '[]');
    window.localStorage.setItem('agente-chat:u2:w9:conversaId', '"c"');
    window.localStorage.setItem('agente-chat-mensagens', '[]');
    window.localStorage.setItem('agente-chat-conversaId', '"c"');
    window.localStorage.setItem('outra-coisa', '1');

    clearAgenteChatStorage();

    expect(Object.keys(window.localStorage)).toEqual(['outra-coisa']);
  });
});
