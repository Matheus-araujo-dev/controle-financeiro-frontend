/** Central de pendências: ligada por padrão; `VITE_PRODUCT_PENDING_ENABLED=false` oculta menu e rota. */
export function isPendingCenterEnabled() {
  return import.meta.env.VITE_PRODUCT_PENDING_ENABLED !== 'false';
}
