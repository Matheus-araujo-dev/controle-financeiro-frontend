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

describe('alturas de controle padronizadas (PROD-06)', () => {
  it('formulários usam o token de 52 px e filtros o de 44 px', async () => {
    const { formFieldClass, formCompactFieldClass, ToggleField } = await import('./FormPrimitives');
    const { ComboBox } = await import('./ComboBox');
    const { DateInput } = await import('./DateInput');
    expect(formFieldClass).toContain('min-h-control-lg');
    expect(formCompactFieldClass).toContain('min-h-control-lg');
    const { container } = render(
      <>
        <ComboBox aria-label="Form" options={[]} />
        <ComboBox aria-label="Filtro" compact options={[]} />
        <DateInput aria-label="Data" />
        <ToggleField checked={false} onChange={() => {}} label="Opção" />
      </>
    );
    expect(container.innerHTML).not.toContain('54px');
    expect(screen.getByLabelText('Form').parentElement?.className).toContain('h-control-lg');
    expect(screen.getByLabelText('Filtro').parentElement?.className).toContain('h-control');
    expect(screen.getByLabelText('Data').parentElement?.className).toContain('min-h-control-lg');
  });

  it('switch desligado tem trilho visível sobre o fundo do campo', async () => {
    const { ToggleField } = await import('./FormPrimitives');
    render(<ToggleField checked={false} onChange={() => {}} label="Opção" />);
    const track = screen.getByRole('switch').querySelector('[aria-hidden="true"]');
    expect(track?.className).toContain('bg-on-surface/25');
  });
});
