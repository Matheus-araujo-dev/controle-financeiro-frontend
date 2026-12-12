import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { DashboardCollapsibleSection } from './DashboardCollapsibleSection';

describe('DashboardCollapsibleSection', () => {
  function renderSection() {
    render(
      <DashboardCollapsibleSection title="Cash Pulse" icon="bar_chart" summary="2 dias críticos" className="max-md:order-9">
        <p>Conteúdo do cartão</p>
      </DashboardCollapsibleSection>
    );
    const toggle = screen.getByRole('button', { name: /Cash Pulse/ });
    const region = document.getElementById(toggle.getAttribute('aria-controls') ?? '')!;
    return { toggle, region };
  }

  it('começa recolhida no celular e mantém o conteúdo montado', () => {
    const { toggle, region } = renderSection();

    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(toggle).toHaveTextContent('2 dias críticos');
    expect(region).toHaveClass('max-md:hidden');
    // O conteúdo continua no DOM: só é ocultado por CSS abaixo de md.
    expect(screen.getByText('Conteúdo do cartão')).toBeInTheDocument();
  });

  it('expande e recolhe ao tocar no cabeçalho', () => {
    const { toggle, region } = renderSection();

    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    expect(region).not.toHaveClass('max-md:hidden');

    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(region).toHaveClass('max-md:hidden');
  });

  it('não interfere no layout a partir de md (wrapper e região viram display: contents; cabeçalho some)', () => {
    const { toggle, region } = renderSection();

    expect(toggle).toHaveClass('md:hidden');
    expect(region).toHaveClass('md:contents');
    expect(region.parentElement).toHaveClass('md:contents', 'max-md:order-9');
  });
});
