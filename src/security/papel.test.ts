import { navigationForPapel } from '../constants/navigation';
import { temPapel } from './papel';

describe('temPapel (SEG-09)', () => {
  it('compara pelo nível do papel', () => {
    expect(temPapel('Administrador', 'Membro')).toBe(true);
    expect(temPapel('Membro', 'Membro')).toBe(true);
    expect(temPapel('Visualizador', 'Membro')).toBe(false);
    expect(temPapel('Membro', 'Administrador')).toBe(false);
  });

  it('sem papel conhecido não esconde nada (o backend decide)', () => {
    expect(temPapel(null, 'Administrador')).toBe(true);
    expect(temPapel(undefined, 'Membro')).toBe(true);
    expect(temPapel('Desconhecido', 'Membro')).toBe(true);
  });
});

describe('navigationForPapel (SEG-09)', () => {
  const keys = (papel: string | null) => navigationForPapel(papel).flatMap((group) => group.items.map((item) => item.key));

  it('esconde Chaves de API do Visualizador e mantém para Membro e Administrador', () => {
    expect(keys('Visualizador')).not.toContain('/seguranca/api-keys');
    expect(keys('Membro')).toContain('/seguranca/api-keys');
    expect(keys('Administrador')).toContain('/seguranca/api-keys');
    expect(keys('Visualizador')).toContain('/familia');
  });
});
