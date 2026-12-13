import { COMPACT_VIEWPORT_QUERY } from '../../hooks/useMediaQuery';

/**
 * Relatório em retrato (layout "celular") quando a tela é estreita (UX-W-24). Antes a escolha
 * usava `isPwa()`: o PWA instalado no desktop recebia o retrato e o celular no navegador, o A4
 * paisagem. `isPwa()` continua só onde importa o modo standalone (download no iOS).
 */
export function prefersCompactReport(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
  return window.matchMedia(COMPACT_VIEWPORT_QUERY).matches;
}
