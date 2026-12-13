import { fireEvent, render, screen } from '@testing-library/react';
import { FormSection } from './FormSection';

describe('FormSection', () => {
  it('renderiza seção com título', () => {
    render(<FormSection title="Dados">conteúdo</FormSection>);
    expect(screen.getByRole('heading', { name: 'Dados' })).toBeInTheDocument();
  });

  it('recolhível começa fechada com defaultOpen=false e abre pelo resumo (UX-W-19)', () => {
    const { container } = render(
      <FormSection title="Detalhes" collapsible defaultOpen={false}>
        <input aria-label="Observação" />
      </FormSection>
    );
    const details = container.querySelector('details')!;
    expect(details.open).toBe(false);
    details.open = true;
    fireEvent(details, new Event('toggle'));
    expect(details.open).toBe(true);
  });

  it('forceOpen reabre a seção (erro dentro dela)', () => {
    const { container, rerender } = render(
      <FormSection title="Rateio" collapsible defaultOpen={false}>x</FormSection>
    );
    expect(container.querySelector('details')!.open).toBe(false);
    rerender(<FormSection title="Rateio" collapsible defaultOpen={false} forceOpen>x</FormSection>);
    expect(container.querySelector('details')!.open).toBe(true);
  });
});
