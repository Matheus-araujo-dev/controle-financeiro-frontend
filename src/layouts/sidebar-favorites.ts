import { useCallback, useState } from 'react';

const STORAGE_KEY = 'sidebar-favoritos';
const MAX_FAVORITES = 6;

/** Favoritos do menu lateral (PROD-04): preferência do aparelho, em localStorage. */
export function readFavorites(): string[] {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]');
    return Array.isArray(parsed) ? parsed.filter((item): item is string => typeof item === 'string') : [];
  } catch {
    return [];
  }
}

export function toggleFavorite(favorites: string[], key: string): string[] {
  if (favorites.includes(key)) return favorites.filter((item) => item !== key);
  return [...favorites, key].slice(-MAX_FAVORITES);
}

export function useSidebarFavorites() {
  const [favorites, setFavorites] = useState<string[]>(readFavorites);
  const toggle = useCallback((key: string) => {
    setFavorites((current) => {
      const next = toggleFavorite(current, key);
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      } catch {
        /* vale só nesta aba */
      }
      return next;
    });
  }, []);
  return { favorites, toggle };
}
