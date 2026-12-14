import { validarTamanhoAnexo } from './agente-anexo';

describe('validarTamanhoAnexo (R2-FE-31)', () => {
  const MB = 1024 * 1024;
  it('aceita arquivos dentro do limite do backend', () => {
    expect(validarTamanhoAnexo({ name: 'foto.JPG', size: 10 * MB })).toBeNull();
    expect(validarTamanhoAnexo({ name: 'extrato.pdf', size: 20 * MB })).toBeNull();
  });
  it('recusa antes do upload, com o limite de cada tipo', () => {
    expect(validarTamanhoAnexo({ name: 'foto.png', size: 10 * MB + 1 })).toBe('O arquivo é grande demais para o assistente: o limite para imagens e áudios é de 10 MB.');
    expect(validarTamanhoAnexo({ name: 'extrato.csv', size: 20 * MB + 1 })).toBe('O arquivo é grande demais para o assistente: o limite para documentos é de 20 MB.');
  });
});
