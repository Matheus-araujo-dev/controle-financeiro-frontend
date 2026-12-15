import { toPessoaComboOption } from './pessoa-combo';

describe('toPessoaComboOption', () => {
  it('marca avulsa e deixa só na busca', () => {
    expect(toPessoaComboOption({ label: 'Padaria', value: '1', avulsa: true })).toEqual({
      value: '1', label: 'Padaria · avulsa', displayText: 'Padaria', searchOnly: true
    });
  });

  it('cadastrada fica igual', () => {
    expect(toPessoaComboOption({ label: 'Ana', value: '2' })).toEqual({ value: '2', label: 'Ana' });
  });
});
