import { render, screen } from '@testing-library/react';
import { FormField } from './FormPrimitives';

describe('FormField', () => {
  it('associa rótulo, dica e erro ao controle com id automático (PROD-06)', () => {
    render(
      <FormField label="Descrição" hint="Como aparece no extrato" error="Obrigatório">
        {(control) => <input {...control} />}
      </FormField>
    );
    const input = screen.getByLabelText('Descrição');
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(input).toHaveAccessibleDescription('Como aparece no extrato Obrigatório');
  });
});
