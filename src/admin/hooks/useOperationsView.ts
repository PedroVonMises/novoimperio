import { useCallback, useEffect, useState } from 'react';
import { AdminApiError } from '../api';

interface OperationsViewState<T> {
  data: T | null;
  error: string | null;
  setData: (data: T) => void;
}

/** Carrega uma consulta de `/api/admin/operations`; `load` precisa ter referência estável. */
export function useOperationsView<T>(
  load: () => Promise<T>,
  onUnauthorized: (message?: string) => void,
): OperationsViewState<T> {
  const [data, setDataState] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setDataState(null);
    setError(null);
    load()
      .then((result) => active && setDataState(result))
      .catch((err: unknown) => {
        if (!active) return;
        if (err instanceof AdminApiError && err.status === 401) onUnauthorized();
        else setError('Não foi possível carregar. Saia desta tela e abra de novo.');
      });
    return () => {
      active = false;
    };
  }, [load, onUnauthorized]);

  const setData = useCallback((next: T) => setDataState(next), []);
  return { data, error, setData };
}
