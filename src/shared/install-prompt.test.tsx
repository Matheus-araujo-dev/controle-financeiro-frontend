import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { resetInstallPromptForTests, startInstallPromptCapture, useInstallPrompt } from './install-prompt';

function Probe() {
  const install = useInstallPrompt();
  return install.available ? <button type="button" onClick={() => void install.prompt()}>Instalar app</button> : <span>indisponível</span>;
}

describe('convite de instalação do app (S12)', () => {
  beforeEach(() => resetInstallPromptForTests());

  it('guarda o convite do navegador, oferece o botão e some depois de usado', async () => {
    startInstallPromptCapture();
    startInstallPromptCapture();
    render(<Probe />);
    expect(screen.getByText('indisponível')).toBeInTheDocument();

    const prompt = vi.fn().mockResolvedValue(undefined);
    const event = Object.assign(new Event('beforeinstallprompt', { cancelable: true }), { prompt, userChoice: Promise.resolve({ outcome: 'accepted' as const }) });
    act(() => { window.dispatchEvent(event); });
    expect(event.defaultPrevented).toBe(true);

    await userEvent.click(screen.getByRole('button', { name: 'Instalar app' }));
    expect(prompt).toHaveBeenCalledTimes(1);
    expect(screen.getByText('indisponível')).toBeInTheDocument();
  });
});
