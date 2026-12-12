import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';

/** URL is the state source so browser back/forward restores report filters. */
export function useReportUrlState<T extends string | string[]>(key: string, fallback: T, validate?: (value: T) => boolean): [T, (value: T) => void] {
  const [params, setParams] = useSearchParams();
  const raw = params.get(key);
  let value = fallback;
  if (raw !== null) {
    if (Array.isArray(fallback)) {
      try {
        const parsed: unknown = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.every(item => typeof item === 'string')) value = parsed as T;
      } catch { /* Invalid URL values use the existing default. */ }
    } else value = raw as T;
  }
  if (validate && !validate(value)) value = fallback;
  return [value, next => setParams(previous => {
    const updated = new URLSearchParams(previous);
    if (JSON.stringify(next) === JSON.stringify(fallback)) updated.delete(key);
    else updated.set(key, Array.isArray(next) ? JSON.stringify(next) : next);
    return updated;
  }, { replace: key !== 'activeReport' })];
}

/**
 * Texto de busca com estado local e escrita na URL só depois que a digitação para.
 * Cada `history.replaceState` por tecla re-renderiza a página inteira e o Safari/iOS
 * limita essas chamadas (100 em 30 s). Voltar/avançar no navegador ainda restaura o texto.
 */
export function useReportUrlTextState(key: string, delay = 400): [string, (value: string) => void] {
  const [urlValue, setUrlValue] = useReportUrlState<string>(key, '');
  const [local, setLocal] = useState(urlValue);
  const [lastUrlValue, setLastUrlValue] = useState(urlValue);
  const [written, setWritten] = useState<string | null>(null);
  if (urlValue !== lastUrlValue) {
    setLastUrlValue(urlValue);
    // Mudança externa (voltar/avançar): a URL manda. Nossa própria escrita não sobrescreve o que já foi digitado depois.
    if (urlValue !== written) setLocal(urlValue);
  }

  const setUrlValueRef = useRef(setUrlValue);
  useEffect(() => {
    setUrlValueRef.current = setUrlValue;
  });

  useEffect(() => {
    if (local === urlValue) return undefined;
    const timer = setTimeout(() => {
      setWritten(local);
      setUrlValueRef.current(local);
    }, delay);
    return () => clearTimeout(timer);
  }, [local, urlValue, delay]);

  return [local, setLocal];
}
