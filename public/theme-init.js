// Aplica o tema escolhido antes do CSS e do bundle (R2-FE-30): sem isto, quem escolheu o tema
// claro num sistema escuro vê a tela escura até o JavaScript carregar. Arquivo externo porque a
// CSP não permite script inline. Mantém a mesma regra de `src/store/theme-store.ts`.
(function () {
  var COLORS = { dark: '#0d0f11', light: '#f3f5f4' };
  var preference = 'system';
  try {
    var stored = localStorage.getItem('theme-preference');
    if (stored === 'light' || stored === 'dark' || stored === 'system') preference = stored;
  } catch (error) {
    /* storage indisponível: segue o sistema */
    void error;
  }
  var theme = preference;
  if (preference === 'system') {
    theme = window.matchMedia && window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
  }
  var root = document.documentElement;
  root.dataset.theme = theme;
  root.style.colorScheme = theme;
  var metas = document.querySelectorAll('meta[name="theme-color"]');
  for (var index = 0; index < metas.length; index += 1) {
    metas[index].setAttribute('content', COLORS[theme]);
    metas[index].removeAttribute('media');
  }
})();
