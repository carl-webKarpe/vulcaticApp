import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useState } from 'react';

const FAVORITES_KEY = '@vulcatic/favorites_v1';

export function useFavorites() {
  const [ids, setIds] = useState<number[]>([]);

  useEffect(() => {
    AsyncStorage.getItem(FAVORITES_KEY)
      .then((raw) => {
        if (!raw) return;
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) setIds(parsed.filter((n) => typeof n === 'number'));
      })
      .catch(() => {});
  }, []);

  const toggleFavorite = useCallback((placeId: number) => {
    setIds((cur) => {
      const next = cur.includes(placeId) ? cur.filter((id) => id !== placeId) : [...cur, placeId];
      AsyncStorage.setItem(FAVORITES_KEY, JSON.stringify(next)).catch(() => {});
      return next;
    });
  }, []);

  const isFavorite = useCallback((placeId: number) => ids.includes(placeId), [ids]);

  return { favorites: ids, isFavorite, toggleFavorite };
}
